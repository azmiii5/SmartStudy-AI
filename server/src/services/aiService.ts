import { z } from 'zod';
import { getAiConfig, OPENROUTER_CHAT_URL, type AiFeatureKey } from '../config/aiConfig.js';
import { env, isOpenRouterConfigured } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export interface StudentContext {
  fullName?: string;
  educationLevel: string;
  gradeLevel: string;
  preferredSubjects?: string[];
}

export type ExplanationStyle = 'sederhana' | 'detail' | 'bertahap' | 'dengan_contoh';

interface OpenRouterMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenRouterCompletionResponse {
  id?: string;
  model?: string;
  choices?: Array<{
    message?: { role?: string; content?: string };
    delta?: { content?: string };
    finish_reason?: string | null;
  }>;
  usage?: {
    total_tokens?: number;
  };
  error?: {
    message?: string;
    code?: number | string;
  };
}

const MAX_SUMMARY_INPUT_CHARS = 15000;
const MAX_TUTOR_MESSAGE_CHARS = 2500;
const MAX_TUTOR_HISTORY = 12;

function buildStudentContextBlock(student: StudentContext, subject?: string): string {
  const subjectsText =
    student.preferredSubjects && student.preferredSubjects.length > 0
      ? student.preferredSubjects.join(', ')
      : 'Umum';
  return [
    `Profil Siswa:`,
    `- Jenjang Pendidikan: ${student.educationLevel || 'SMA'}`,
    `- Kelas/Tingkat: ${student.gradeLevel || 'Kelas 10'}`,
    `- Minat Mata Pelajaran: ${subjectsText}`,
    subject ? `- Mata Pelajaran Saat Ini: ${subject}` : null,
    `Sesuaikan kosakata, kedalaman materi, dan contoh soal dengan jenjang & kelas tersebut dalam Bahasa Indonesia yang jelas.`,
  ]
    .filter(Boolean)
    .join('\n');
}

function mapProviderHttpError(status: number, rawBody: string): { message: string; retryable: boolean; statusCode: number; code: string } {
  let detail = '';
  try {
    const parsed = JSON.parse(rawBody) as OpenRouterCompletionResponse;
    detail = parsed?.error?.message || '';
  } catch {
    detail = rawBody.slice(0, 160);
  }

  if (status === 401 || status === 403) {
    return {
      message: 'Kunci API OpenRouter tidak valid atau ditolak. Periksa OPENROUTER_API_KEY di server/.env.',
      retryable: false,
      statusCode: 502,
      code: 'AI_AUTH_ERROR',
    };
  }
  if (status === 402) {
    return {
      message: 'Kuota atau kredit OpenRouter sudah habis. Gunakan model gratis atau periksa saldo akun OpenRouter.',
      retryable: false,
      statusCode: 503,
      code: 'AI_QUOTA_EXCEEDED',
    };
  }
  if (status === 429) {
    return {
      message: 'Layanan AI sedang mengalami batas permintaan (rate limit). Coba lagi beberapa saat lagi.',
      retryable: true,
      statusCode: 429,
      code: 'AI_RATE_LIMITED',
    };
  }
  if (status === 404 || status === 502 || status === 503 || status === 504) {
    return {
      message: `Model AI sementara tidak tersedia (${detail || `HTTP ${status}`}).`,
      retryable: true,
      statusCode: 503,
      code: 'AI_PROVIDER_UNAVAILABLE',
    };
  }

  return {
    message: `Layanan AI gagal memproses permintaan${detail ? `: ${detail}` : '.'}`,
    retryable: status >= 500,
    statusCode: 502,
    code: 'AI_PROVIDER_ERROR',
  };
}

function ensureConfigured() {
  if (!isOpenRouterConfigured()) {
    throw new AppError(
      'Layanan AI belum aktif karena OPENROUTER_API_KEY belum diisi pada server/.env.',
      503,
      'AI_NOT_CONFIGURED'
    );
  }
}

function buildOpenRouterHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${env.openRouterApiKey}`,
    'HTTP-Referer': env.openRouterSiteUrl,
    'X-Title': env.openRouterAppName,
  };
}

function extractJsonObject(rawText: string): unknown {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const slice = cleaned.slice(firstBrace, lastBrace + 1);
      return JSON.parse(slice);
    }
    throw new Error('Respons AI tidak berbentuk JSON yang valid.');
  }
}

async function callOpenRouterOnce(params: {
  model: string;
  messages: OpenRouterMessage[];
  temperature: number;
  maxTokens: number;
  signal?: AbortSignal;
}): Promise<{ content: string; modelUsed: string; tokensUsed: number | null }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.aiTimeoutMs);

  const onExternalAbort = () => controller.abort();
  params.signal?.addEventListener('abort', onExternalAbort);

  try {
    const response = await fetch(OPENROUTER_CHAT_URL, {
      method: 'POST',
      headers: buildOpenRouterHeaders(),
      body: JSON.stringify({
        model: params.model,
        messages: params.messages,
        temperature: params.temperature,
        max_tokens: params.maxTokens,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text();
      const mapped = mapProviderHttpError(response.status, errText);
      const error = new AppError(mapped.message, mapped.statusCode, mapped.code) as AppError & {
        retryable?: boolean;
      };
      error.retryable = mapped.retryable;
      throw error;
    }

    const data = (await response.json()) as OpenRouterCompletionResponse;
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      const emptyErr = new AppError(
        'Model AI mengembalikan respons kosong.',
        502,
        'AI_EMPTY_RESPONSE'
      ) as AppError & { retryable?: boolean };
      emptyErr.retryable = true;
      throw emptyErr;
    }

    return {
      content,
      modelUsed: data.model || params.model,
      tokensUsed: data.usage?.total_tokens ?? null,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      const timeoutErr = new AppError(
        'Permintaan ke layanan AI melewati batas waktu (timeout). Silakan coba lagi.',
        504,
        'AI_TIMEOUT'
      ) as AppError & { retryable?: boolean };
      timeoutErr.retryable = true;
      throw timeoutErr;
    }
    throw new AppError(
      'Tidak dapat terhubung ke layanan AI OpenRouter. Periksa koneksi internet server.',
      503,
      'AI_NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timeout);
    params.signal?.removeEventListener('abort', onExternalAbort);
  }
}

async function requestStructuredJson<T>(
  feature: AiFeatureKey,
  messages: OpenRouterMessage[],
  schema: z.ZodType<T, z.ZodTypeDef, unknown>
): Promise<{ data: T; modelUsed: string; tokensUsed: number | null }> {
  ensureConfigured();
  const cfg = getAiConfig(feature);
  let lastError: AppError | null = null;

  for (const model of cfg.models) {
    try {
      const result = await callOpenRouterOnce({
        model,
        messages,
        temperature: cfg.temperature,
        maxTokens: cfg.maxTokens,
      });

      const parsed = extractJsonObject(result.content);
      const validated = schema.parse(parsed);
      return {
        data: validated,
        modelUsed: result.modelUsed,
        tokensUsed: result.tokensUsed,
      };
    } catch (err) {
      if (err instanceof z.ZodError || (err instanceof Error && err.message.includes('JSON'))) {
        lastError = new AppError(
          'Format respons AI tidak sesuai struktur yang diharapkan. Silakan coba ulang.',
          502,
          'AI_INVALID_JSON'
        );
        continue; // try next configured model
      }
      if (err instanceof AppError) {
        lastError = err;
        const retryable = (err as AppError & { retryable?: boolean }).retryable;
        if (retryable) continue;
        throw err;
      }
      throw err;
    }
  }

  throw (
    lastError ??
    new AppError(
      'Semua model AI sedang sibuk atau tidak tersedia. Silakan coba lagi nanti.',
      503,
      'AI_UNAVAILABLE'
    )
  );
}

// ============================================================================
// 1. askTutor() — Supports SSE streaming & non-streaming fallback
// ============================================================================

export async function askTutor(params: {
  student: StudentContext;
  subject: string;
  explanationStyle: ExplanationStyle;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  question: string;
  stream?: boolean;
  onChunk?: (delta: string) => void;
  signal?: AbortSignal;
}): Promise<{ content: string; modelUsed: string; tokensUsed: number | null }> {
  ensureConfigured();

  const styleInstructions: Record<ExplanationStyle, string> = {
    sederhana:
      'Gunakan bahasa sehari-hari yang mudah dipahami, kalimat ringkas, dan analogi sederhana.',
    detail:
      'Berikan penjelasan mendalam mencakup definisi formal, konsep inti, alasan di balik rumus/teori, serta catatan penting.',
    bertahap:
      'Susun penjelasan menjadi langkah bernomor (Langkah 1, Langkah 2, dst.) secara logis dari dasar ke kesimpulan.',
    dengan_contoh:
      'Jelaskan konsepnya lalu selalu sertakan minimal satu contoh konkret atau latihan kecil beserta pembahasan singkat.',
  };

  const systemPrompt = `Kamu adalah AI Tutor SmartStudy AI yang sabar, edukatif, dan mendukung siswa belajar secara mandiri.
Peranmu adalah MEMBIMBING pemahaman siswa, bukan sekadar melempar jawaban akhir tanpa penjelasan.
Jika siswa meminta jawaban PR/soal langsung, bantu siswa memahami konsepnya dan tunjukkan cara mengerjakannya langkah demi langkah, lalu ajukan 1 pertanyaan reflektif singkat di akhir untuk mengecek pemahaman mereka.

${buildStudentContextBlock(params.student, params.subject)}

Gaya Penjelasan Pilihan Siswa (${params.explanationStyle}):
${styleInstructions[params.explanationStyle]}

Aturan Format:
- Gunakan Markdown yang rapi.
- Untuk rumus matematika, gunakan format LaTeX: $...$ untuk inline dan $$...$$ untuk blok persamaan.
- Jika membahas pemrograman, sertakan blok kode Markdown dengan penanda bahasa (misalnya \`\`\`python).`;

  const trimmedHistory = params.history
    .slice(-MAX_TUTOR_HISTORY)
    .map((msg) => ({
      role: msg.role,
      content: msg.content.slice(0, 3000),
    }));

  const safeQuestion = params.question.trim().slice(0, MAX_TUTOR_MESSAGE_CHARS);

  const messages: OpenRouterMessage[] = [
    { role: 'system', content: systemPrompt },
    ...trimmedHistory,
    { role: 'user', content: safeQuestion },
  ];

  const cfg = getAiConfig('tutor');

  if (!params.stream || !params.onChunk) {
    let lastError: AppError | null = null;
    for (const model of cfg.models) {
      try {
        return await callOpenRouterOnce({
          model,
          messages,
          temperature: cfg.temperature,
          maxTokens: cfg.maxTokens,
          signal: params.signal,
        });
      } catch (err) {
        if (err instanceof AppError) {
          lastError = err;
          if ((err as AppError & { retryable?: boolean }).retryable) continue;
          throw err;
        }
        throw err;
      }
    }
    throw (
      lastError ??
      new AppError('Layanan AI Tutor sementara tidak tersedia.', 503, 'AI_UNAVAILABLE')
    );
  }

  // Streaming path with fallback across models if connection fails before data flows
  let lastStreamError: AppError | null = null;

  for (const model of cfg.models) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), env.aiTimeoutMs);
    const onExternalAbort = () => controller.abort();
    params.signal?.addEventListener('abort', onExternalAbort);

    let fullContent = '';
    try {
      const response = await fetch(OPENROUTER_CHAT_URL, {
        method: 'POST',
        headers: buildOpenRouterHeaders(),
        body: JSON.stringify({
          model,
          messages,
          temperature: cfg.temperature,
          max_tokens: cfg.maxTokens,
          stream: true,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const errText = await response.text();
        const mapped = mapProviderHttpError(response.status, errText);
        const appErr = new AppError(mapped.message, mapped.statusCode, mapped.code) as AppError & {
          retryable?: boolean;
        };
        appErr.retryable = mapped.retryable;
        throw appErr;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') continue;

          try {
            const chunk = JSON.parse(payload) as OpenRouterCompletionResponse;
            const delta = chunk.choices?.[0]?.delta?.content;
            if (delta) {
              fullContent += delta;
              params.onChunk(delta);
            }
          } catch {
            // ignore incomplete SSE comments or non-JSON keepalives
          }
        }
      }

      if (!fullContent.trim()) {
        throw new AppError('AI Tutor tidak mengembalikan jawaban.', 502, 'AI_EMPTY_RESPONSE');
      }

      return {
        content: fullContent.trim(),
        modelUsed: model,
        tokensUsed: null,
      };
    } catch (err) {
      if (fullContent.length > 0) {
        return { content: fullContent.trim(), modelUsed: model, tokensUsed: null };
      }
      if (err instanceof AppError) {
        lastStreamError = err;
        if ((err as AppError & { retryable?: boolean }).retryable) continue;
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        lastStreamError = new AppError(
          'Permintaan AI Tutor melewati batas waktu.',
          504,
          'AI_TIMEOUT'
        );
        continue;
      }
      lastStreamError = new AppError(
        'Gagal terhubung ke layanan AI OpenRouter.',
        503,
        'AI_NETWORK_ERROR'
      );
    } finally {
      clearTimeout(timeout);
      params.signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  throw (
    lastStreamError ??
    new AppError('AI Tutor sedang tidak tersedia. Silakan coba lagi nanti.', 503, 'AI_UNAVAILABLE')
  );
}

// ============================================================================
// 2. generateSummary()
// ============================================================================

const summaryOutputSchema = z.object({
  title: z.string().min(2).max(200),
  short_summary: z.string().min(10),
  full_summary: z.string().min(20),
  key_points: z.array(z.string().min(2)).min(2).max(12),
  key_terms: z
    .array(
      z.object({
        term: z.string().min(1),
        definition: z.string().min(2),
      })
    )
    .min(1)
    .max(15),
  conclusion: z.string().min(5),
});

export type GeneratedSummaryOutput = z.infer<typeof summaryOutputSchema>;

export async function generateSummary(params: {
  student: StudentContext;
  title?: string;
  subject?: string;
  contentText: string;
}): Promise<{ data: GeneratedSummaryOutput; modelUsed: string; tokensUsed: number | null }> {
  const safeContent = params.contentText.trim().slice(0, MAX_SUMMARY_INPUT_CHARS);
  if (safeContent.length < 30) {
    throw new AppError('Teks materi minimal 30 karakter untuk dirangkum.', 400, 'INPUT_TOO_SHORT');
  }

  const systemPrompt = `Kamu adalah asisten perangkum materi akademik SmartStudy AI.
Tugasmu merangkum materi secara akurat dalam Bahasa Indonesia tanpa mengarang fakta di luar konteks materi.

${buildStudentContextBlock(params.student, params.subject)}

WAJIB keluarkan HANYA objek JSON valid tanpa teks tambahan di luar JSON, dengan struktur persis berikut:
{
  "title": "Judul rangkuman yang jelas",
  "short_summary": "Ringkasan padat 2-4 kalimat",
  "full_summary": "Penjelasan lengkap terstruktur dalam beberapa paragraf",
  "key_points": ["poin penting 1", "poin penting 2", "..."],
  "key_terms": [
    { "term": "Istilah 1", "definition": "Definisi ringkas dan akurat" }
  ],
  "conclusion": "Kesimpulan inti materi"
}`;

  const userPrompt = `Judul/Topik (opsional): ${params.title || 'Otomatis dari materi'}
Mata Pelajaran: ${params.subject || 'Umum'}

Materi Sumber:
"""
${safeContent}
"""`;

  return requestStructuredJson(
    'summary',
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    summaryOutputSchema
  );
}

// ============================================================================
// 3. generateQuiz()
// ============================================================================

const quizQuestionSchema = z.object({
  question_type: z.enum(['multiple_choice', 'true_false', 'short_answer']),
  question_text: z.string().min(5),
  options: z.array(z.string()).default([]),
  correct_answer: z.string().min(1),
  explanation: z.string().min(5),
  topic_tag: z.string().optional().default('Umum'),
});

const quizOutputSchema = z.object({
  title: z.string().min(3),
  questions: z.array(quizQuestionSchema).min(1).max(20),
});

export type GeneratedQuizOutput = z.infer<typeof quizOutputSchema>;

export async function generateQuiz(params: {
  student: StudentContext;
  subject: string;
  topic: string;
  difficulty: 'mudah' | 'sedang' | 'sulit';
  questionCount: number;
  questionType: 'multiple_choice' | 'true_false' | 'short_answer' | 'mixed';
}): Promise<{ data: GeneratedQuizOutput; modelUsed: string; tokensUsed: number | null }> {
  const safeCount = Math.max(1, Math.min(15, params.questionCount));

  const typeRule =
    params.questionType === 'mixed'
      ? 'Kombinasikan soal multiple_choice, true_false, dan short_answer.'
      : `Semua soal HARUS bertipe "${params.questionType}".`;

  const systemPrompt = `Kamu adalah pembuat soal evaluasi pendidikan SmartStudy AI.
Buatlah soal berkualitas tinggi, jelas, tidak ambigu, dan sesuai kurikulum tingkat siswa.

${buildStudentContextBlock(params.student, params.subject)}

Aturan tipe soal:
- ${typeRule}
- Untuk "multiple_choice": "options" wajib berisi 4 pilihan jawaban bersih (tanpa huruf A/B/C/D di awal atau konsisten, dan "correct_answer" harus sama persis dengan salah satu isi di "options").
- Untuk "true_false": "options" wajib ["Benar", "Salah"] dan "correct_answer" harus "Benar" atau "Salah".
- Untuk "short_answer": "options" wajib [] dan "correct_answer" berupa jawaban singkat padat (1-4 kata atau angka).

WAJIB keluarkan HANYA objek JSON valid dengan struktur:
{
  "title": "Judul Kuis",
  "questions": [
    {
      "question_type": "multiple_choice",
      "question_text": "Pertanyaan...",
      "options": ["Opsi 1", "Opsi 2", "Opsi 3", "Opsi 4"],
      "correct_answer": "Opsi 1",
      "explanation": "Pembahasan lengkap mengapa jawaban ini benar",
      "topic_tag": "Subtopik spesifik"
    }
  ]
}`;

  const userPrompt = `Buat tepat ${safeCount} soal latihan.
Mata Pelajaran: ${params.subject}
Topik: ${params.topic}
Tingkat Kesulitan: ${params.difficulty}
Jenis Soal: ${params.questionType}`;

  const result = await requestStructuredJson(
    'quiz',
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    quizOutputSchema
  );

  // Normalize options & true_false consistency
  const normalizedQuestions = result.data.questions.map((q) => {
    if (q.question_type === 'true_false') {
      const normalizedAns = q.correct_answer.toLowerCase().includes('salah') ||
        q.correct_answer.toLowerCase() === 'false'
        ? 'Salah'
        : 'Benar';
      return {
        ...q,
        options: ['Benar', 'Salah'],
        correct_answer: normalizedAns,
      };
    }
    if (q.question_type === 'short_answer') {
      return { ...q, options: [] };
    }
    return q;
  });

  return {
    ...result,
    data: {
      title: result.data.title,
      questions: normalizedQuestions,
    },
  };
}

// ============================================================================
// 4. explainAnswer()
// ============================================================================

const explainOutputSchema = z.object({
  misconception_analysis: z.string().min(5),
  step_by_step_explanation: z.string().min(10),
  concept_reminder: z.string().min(5),
  practice_tip: z.string().min(5),
});

export type ExplainAnswerOutput = z.infer<typeof explainOutputSchema>;

export async function explainAnswer(params: {
  student: StudentContext;
  subject: string;
  topic?: string;
  questionText: string;
  userAnswer: string;
  correctAnswer: string;
  existingExplanation?: string;
}): Promise<{ data: ExplainAnswerOutput; modelUsed: string; tokensUsed: number | null }> {
  const systemPrompt = `Kamu adalah AI Tutor analisis kesalahan belajar SmartStudy AI.
Bantu siswa memahami mengapa jawaban mereka kurang tepat dan bagaimana cara berpikir menuju jawaban benar.

${buildStudentContextBlock(params.student, params.subject)}

WAJIB keluarkan HANYA JSON valid:
{
  "misconception_analysis": "Analisis letak kekeliruan atau miskonsepsi pada jawaban siswa",
  "step_by_step_explanation": "Penjelasan langkah demi langkah untuk menjawab soal dengan benar",
  "concept_reminder": "Inti konsep atau rumus yang perlu diingat",
  "practice_tip": "Tips praktis agar tidak mengulangi kesalahan serupa"
}`;

  const userPrompt = `Topik: ${params.topic || params.subject}
Pertanyaan: ${params.questionText.slice(0, 1200)}
Jawaban Siswa: ${params.userAnswer || '(Tidak dijawab)'}
Jawaban Benar: ${params.correctAnswer}
Pembahasan Awal: ${params.existingExplanation || '-'}`;

  return requestStructuredJson(
    'explain',
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    explainOutputSchema
  );
}

// ============================================================================
// 5. generateFlashcards()
// ============================================================================

const flashcardsOutputSchema = z.object({
  deck_title: z.string().min(2),
  cards: z
    .array(
      z.object({
        front_text: z.string().min(2),
        back_text: z.string().min(2),
        hint: z.string().optional().default(''),
      })
    )
    .min(2)
    .max(20),
});

export type GeneratedFlashcardsOutput = z.infer<typeof flashcardsOutputSchema>;

export async function generateFlashcards(params: {
  student: StudentContext;
  subject: string;
  topic: string;
  sourceText?: string;
  count?: number;
}): Promise<{ data: GeneratedFlashcardsOutput; modelUsed: string; tokensUsed: number | null }> {
  const cardCount = Math.max(3, Math.min(16, params.count ?? 8));
  const safeSource = (params.sourceText || '').trim().slice(0, 8000);

  const systemPrompt = `Kamu adalah pembuat flashcard active-recall SmartStudy AI.
Setiap kartu harus menguji 1 konsep inti secara tajam (depan: pertanyaan/istilah singkat, belakang: jawaban jelas dan akurat).

${buildStudentContextBlock(params.student, params.subject)}

WAJIB keluarkan HANYA JSON valid:
{
  "deck_title": "Nama Set Flashcard",
  "cards": [
    {
      "front_text": "Pertanyaan atau istilah di sisi depan",
      "back_text": "Jawaban ringkas dan jelas di sisi belakang",
      "hint": "Petunjuk singkat opsional"
    }
  ]
}`;

  const userPrompt = `Buat ${cardCount} flashcard belajar.
Mata Pelajaran: ${params.subject}
Topik: ${params.topic}
${safeSource ? `Catatan/Materi Tambahan:\n${safeSource}` : ''}`;

  return requestStructuredJson(
    'flashcards',
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    flashcardsOutputSchema
  );
}

// ============================================================================
// 6. analyzeProgress()
// ============================================================================

const adaptiveOutputSchema = z.object({
  summary: z.string().min(10),
  strengths: z.array(z.string()).default([]),
  weak_areas: z
    .array(
      z.object({
        subject: z.string(),
        topic: z.string(),
        reason: z.string(),
        recommended_action: z.string(),
      })
    )
    .default([]),
  recommended_difficulty: z.enum(['mudah', 'sedang', 'sulit']),
  recommended_materials: z
    .array(
      z.object({
        title: z.string(),
        subject: z.string(),
        focus: z.string(),
        activity: z.enum(['tutor', 'summary', 'quiz', 'flashcard']),
      })
    )
    .min(1)
    .max(6),
  practice_suggestions: z.array(z.string()).min(1).max(6),
});

export type AdaptiveProgressOutput = z.infer<typeof adaptiveOutputSchema>;

export async function analyzeProgress(params: {
  student: StudentContext;
  progressSnapshot: string;
}): Promise<{ data: AdaptiveProgressOutput; modelUsed: string; tokensUsed: number | null }> {
  const systemPrompt = `Kamu adalah mesin Adaptive Learning SmartStudy AI.
Analisis data riwayat kuis, nilai, topik lemah, dan kebiasaan belajar siswa secara objektif berdasarkan data nyata yang diberikan. Jangan mengarang nilai yang tidak ada dalam data.

${buildStudentContextBlock(params.student)}

WAJIB keluarkan HANYA JSON valid:
{
  "summary": "Ringkasan analisis kondisi belajar siswa saat ini",
  "strengths": ["Kekuatan belajar 1", "..."],
  "weak_areas": [
    {
      "subject": "Nama Mapel",
      "topic": "Nama Topik",
      "reason": "Alasan perlu penguatan berdasarkan nilai/riwayat",
      "recommended_action": "Langkah perbaikan spesifik"
    }
  ],
  "recommended_difficulty": "sedang",
  "recommended_materials": [
    {
      "title": "Judul materi/latihan yang disarankan",
      "subject": "Nama Mapel",
      "focus": "Penjelasan singkat fokus latihan",
      "activity": "quiz"
    }
  ],
  "practice_suggestions": ["Saran strategi belajar 1", "..."]
}`;

  return requestStructuredJson(
    'analyzeProgress',
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: params.progressSnapshot.slice(0, 8000) },
    ],
    adaptiveOutputSchema
  );
}

// ============================================================================
// 7. generateLearningPath()
// ============================================================================

const learningPathOutputSchema = z.object({
  subject: z.string().min(2),
  goal: z.string().min(3),
  overview: z.string().min(10),
  steps: z
    .array(
      z.object({
        step_number: z.number().int().min(1),
        title: z.string().min(3),
        level: z.enum(['Dasar', 'Menengah', 'Lanjutan']),
        description: z.string().min(10),
        key_concepts: z.array(z.string()).min(1).max(8),
        estimated_minutes: z.number().int().min(10).max(240),
        practice_task: z.string().min(5),
      })
    )
    .min(3)
    .max(10),
});

export type LearningPathOutput = z.infer<typeof learningPathOutputSchema>;

export async function generateLearningPath(params: {
  student: StudentContext;
  subject: string;
  goal: string;
  currentAbility: string;
}): Promise<{ data: LearningPathOutput; modelUsed: string; tokensUsed: number | null }> {
  const systemPrompt = `Kamu adalah perancang kurikulum personal SmartStudy AI.
Susun jalur belajar terstruktur dari tingkat Dasar -> Menengah -> Lanjutan berdasarkan jenjang, kelas, target pembelajaran, dan kemampuan siswa saat ini.

${buildStudentContextBlock(params.student, params.subject)}

WAJIB keluarkan HANYA JSON valid:
{
  "subject": "${params.subject}",
  "goal": "Target pembelajaran",
  "overview": "Gambaran umum alur belajar",
  "steps": [
    {
      "step_number": 1,
      "title": "Judul Tahap",
      "level": "Dasar",
      "description": "Apa yang akan dipelajari pada tahap ini",
      "key_concepts": ["Konsep A", "Konsep B"],
      "estimated_minutes": 45,
      "practice_task": "Tugas latihan konkret untuk mengukur pemahaman tahap ini"
    }
  ]
}`;

  const userPrompt = `Mata Pelajaran: ${params.subject}
Target Pembelajaran: ${params.goal}
Kemampuan Siswa Saat Ini: ${params.currentAbility}`;

  return requestStructuredJson(
    'learningPath',
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    learningPathOutputSchema
  );
}
