import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  analyzeProgress,
  askTutor,
  explainAnswer,
  generateFlashcards,
  generateLearningPath,
  generateQuiz,
  generateSummary,
} from '../services/aiService.js';
import { recordStudyActivity } from '../services/activityService.js';
import { extractTextFromPdfBuffer } from '../utils/pdfExtractor.js';

const router = Router();

const aiLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req as AuthenticatedRequest).user?.id || req.ip || 'anonymous',
  message: {
    error: 'Batas permintaan AI sementara tercapai. Tunggu beberapa menit sebelum mengirim lagi.',
  },
});

const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB max
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const isPdfMime =
      file.mimetype === 'application/pdf' || file.mimetype === 'application/x-pdf';
    const isPdfName = file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdfMime && !isPdfName) {
      cb(new AppError('Hanya dokumen berformat PDF (.pdf) yang diizinkan.', 400, 'INVALID_FILE_TYPE'));
      return;
    }
    cb(null, true);
  },
});

function toStudentContext(req: AuthenticatedRequest) {
  const profile = req.userProfile;
  return {
    fullName: profile?.full_name,
    educationLevel: profile?.education_level || 'SMA',
    gradeLevel: profile?.grade_level || 'Kelas 10',
    preferredSubjects: profile?.preferred_subjects || [],
  };
}

// ============================================================================
// POST /api/ai/chat (AI Tutor — SSE streaming & JSON mode)
// ============================================================================

const chatSchema = z.object({
  conversation_id: z.string().uuid().optional().nullable(),
  subject: z.string().trim().min(1).max(100).default('Umum'),
  explanation_style: z
    .enum(['sederhana', 'detail', 'bertahap', 'dengan_contoh'])
    .default('sederhana'),
  message: z.string().trim().min(1, 'Pertanyaan tidak boleh kosong').max(2500),
  stream: z.boolean().optional().default(true),
});

router.post('/chat', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const payload = chatSchema.parse(req.body);
    const userId = req.user.id;
    let conversationId = payload.conversation_id || null;

    if (conversationId) {
      const { data: existingConv, error: convErr } = await req.supabase
        .from('conversations')
        .select('id')
        .eq('id', conversationId)
        .eq('user_id', userId)
        .maybeSingle();

      if (convErr || !existingConv) {
        throw new AppError('Percakapan tidak ditemukan.', 404, 'NOT_FOUND');
      }
    } else {
      const titleCandidate =
        payload.message.length > 60
          ? `${payload.message.slice(0, 57)}...`
          : payload.message;
      const { data: createdConv, error: createErr } = await req.supabase
        .from('conversations')
        .insert({
          user_id: userId,
          title: titleCandidate,
          subject: payload.subject,
          explanation_style: payload.explanation_style,
          education_level: req.userProfile?.education_level || 'SMA',
          grade_level: req.userProfile?.grade_level || 'Kelas 10',
        })
        .select('id')
        .single();

      if (createErr || !createdConv) {
        throw new AppError(`Gagal membuat percakapan: ${createErr?.message}`, 500, 'DB_ERROR');
      }
      conversationId = createdConv.id;
    }

    // Fetch existing conversation messages BEFORE inserting new user message
    const { data: historyRows } = await req.supabase
      .from('messages')
      .select('role, content')
      .eq('conversation_id', conversationId)
      .eq('user_id', userId)
      .order('created_at', { ascending: true })
      .limit(20);

    const history = (historyRows ?? [])
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));

    // Persist user message
    const { error: userMsgErr } = await req.supabase.from('messages').insert({
      conversation_id: conversationId,
      user_id: userId,
      role: 'user',
      content: payload.message,
      explanation_style: payload.explanation_style,
    });

    if (userMsgErr) {
      throw new AppError(`Gagal menyimpan pesan: ${userMsgErr.message}`, 500, 'DB_ERROR');
    }

    if (payload.stream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const abortController = new AbortController();
      req.on('close', () => abortController.abort());

      res.write(
        `event: meta\ndata: ${JSON.stringify({ conversation_id: conversationId })}\n\n`
      );

      try {
        const result = await askTutor({
          student: toStudentContext(req),
          subject: payload.subject,
          explanationStyle: payload.explanation_style,
          history,
          question: payload.message,
          stream: true,
          signal: abortController.signal,
          onChunk: (delta) => {
            res.write(`event: delta\ndata: ${JSON.stringify({ delta })}\n\n`);
          },
        });

        await req.supabase.from('messages').insert({
          conversation_id: conversationId,
          user_id: userId,
          role: 'assistant',
          content: result.content,
          explanation_style: payload.explanation_style,
          tokens_used: result.tokensUsed,
        });

        await req.supabase
          .from('conversations')
          .update({
            explanation_style: payload.explanation_style,
            subject: payload.subject,
          })
          .eq('id', conversationId)
          .eq('user_id', userId);

        await recordStudyActivity({
          supabase: req.supabase,
          userId,
          subject: payload.subject,
          topic: payload.subject,
          activityType: 'tutor',
          referenceId: conversationId ?? undefined,
          durationMinutes: 5,
          incrementMaterial: history.length === 0,
        });

        res.write(
          `event: done\ndata: ${JSON.stringify({
            conversation_id: conversationId,
            model_used: result.modelUsed,
          })}\n\n`
        );
        res.end();
      } catch (streamErr) {
        const errMessage =
          streamErr instanceof Error
            ? streamErr.message
            : 'Layanan AI Tutor mengalami gangguan.';
        res.write(`event: error\ndata: ${JSON.stringify({ error: errMessage })}\n\n`);
        res.end();
      }
      return;
    }

    // Non-streaming JSON response
    const result = await askTutor({
      student: toStudentContext(req),
      subject: payload.subject,
      explanationStyle: payload.explanation_style,
      history,
      question: payload.message,
      stream: false,
    });

    const { data: assistantMessage } = await req.supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        user_id: userId,
        role: 'assistant',
        content: result.content,
        explanation_style: payload.explanation_style,
        tokens_used: result.tokensUsed,
      })
      .select('*')
      .single();

    await recordStudyActivity({
      supabase: req.supabase,
      userId,
      subject: payload.subject,
      topic: payload.subject,
      activityType: 'tutor',
      referenceId: conversationId ?? undefined,
      durationMinutes: 5,
      incrementMaterial: history.length === 0,
    });

    res.json({
      conversation_id: conversationId,
      message: assistantMessage,
      model_used: result.modelUsed,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// POST /api/ai/summary (Smart Summary — Text & PDF via PDF.js)
// ============================================================================

const summaryBodySchema = z.object({
  title: z.string().trim().max(160).optional(),
  subject: z.string().trim().max(100).optional().default('Umum'),
  content_text: z.string().trim().optional(),
});

router.post(
  '/summary',
  requireAuth,
  aiLimiter,
  uploadPdf.single('file'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.supabase || !req.user) {
        throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
      }

      const body = summaryBodySchema.parse(req.body ?? {});
      const userId = req.user.id;

      let sourceText = body.content_text || '';
      let sourceType: 'text' | 'pdf' = 'text';
      let originalFilename: string | null = null;
      let storagePath: string | null = null;
      let fileSizeBytes: number | null = null;
      let pageCount: number | null = null;

      if (req.file) {
        sourceType = 'pdf';
        originalFilename = req.file.originalname;
        fileSizeBytes = req.file.size;

        const extracted = await extractTextFromPdfBuffer(req.file.buffer, req.file.mimetype);
        sourceText = extracted.text;
        pageCount = extracted.pageCount;

        // Best-effort upload to private Supabase Storage bucket
        const safeName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
        const objectPath = `${userId}/${Date.now()}-${safeName}`;
        const { error: uploadErr } = await req.supabase.storage
          .from('study-materials')
          .upload(objectPath, req.file.buffer, {
            contentType: 'application/pdf',
            upsert: false,
          });
        if (!uploadErr) {
          storagePath = objectPath;
        }
      }

      if (!sourceText || sourceText.trim().length < 30) {
        throw new AppError(
          'Masukkan teks materi minimal 30 karakter atau unggah dokumen PDF berisi teks.',
          400,
          'INVALID_INPUT'
        );
      }

      const aiResult = await generateSummary({
        student: toStudentContext(req),
        title: body.title || originalFilename?.replace(/\.pdf$/i, '') || undefined,
        subject: body.subject,
        contentText: sourceText,
      });

      const { data: materialRow } = await req.supabase
        .from('study_materials')
        .insert({
          user_id: userId,
          title: body.title || aiResult.data.title,
          subject: body.subject,
          source_type: sourceType,
          original_filename: originalFilename,
          storage_path: storagePath,
          file_size_bytes: fileSizeBytes,
          content_text: sourceText.slice(0, 30000),
          page_count: pageCount,
        })
        .select('id')
        .single();

      const { data: summaryRow, error: sumErr } = await req.supabase
        .from('summaries')
        .insert({
          user_id: userId,
          material_id: materialRow?.id ?? null,
          title: body.title || aiResult.data.title,
          subject: body.subject,
          short_summary: aiResult.data.short_summary,
          full_summary: aiResult.data.full_summary,
          key_points: aiResult.data.key_points,
          key_terms: aiResult.data.key_terms,
          conclusion: aiResult.data.conclusion,
        })
        .select('*')
        .single();

      if (sumErr || !summaryRow) {
        throw new AppError(`Gagal menyimpan rangkuman: ${sumErr?.message}`, 500, 'DB_ERROR');
      }

      await recordStudyActivity({
        supabase: req.supabase,
        userId,
        subject: body.subject || 'Umum',
        topic: summaryRow.title,
        activityType: 'summary',
        referenceId: summaryRow.id,
        durationMinutes: sourceType === 'pdf' ? 10 : 6,
        incrementMaterial: true,
      });

      res.status(201).json({
        summary: {
          ...summaryRow,
          source_filename: originalFilename,
        },
        model_used: aiResult.modelUsed,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// POST /api/ai/quiz (Quiz Generator)
// ============================================================================

const quizInputSchema = z.object({
  subject: z.string().trim().min(1, 'Mata pelajaran wajib diisi').max(100),
  topic: z.string().trim().min(2, 'Topik wajib diisi').max(160),
  difficulty: z.enum(['mudah', 'sedang', 'sulit']).default('sedang'),
  question_count: z.number().int().min(1).max(15).default(5),
  question_type: z
    .enum(['multiple_choice', 'true_false', 'short_answer', 'mixed'])
    .default('multiple_choice'),
  is_daily_challenge: z.boolean().optional().default(false),
});

router.post('/quiz', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const payload = quizInputSchema.parse(req.body);
    const userId = req.user.id;

    const aiQuiz = await generateQuiz({
      student: toStudentContext(req),
      subject: payload.subject,
      topic: payload.topic,
      difficulty: payload.difficulty,
      questionCount: payload.question_count,
      questionType: payload.question_type,
    });

    const todayIso = new Date().toISOString().slice(0, 10);

    const { data: quizRow, error: quizErr } = await req.supabase
      .from('quizzes')
      .insert({
        user_id: userId,
        title: aiQuiz.data.title,
        subject: payload.subject,
        topic: payload.topic,
        difficulty: payload.difficulty,
        question_type: payload.question_type,
        question_count: aiQuiz.data.questions.length,
        is_daily_challenge: payload.is_daily_challenge,
        challenge_date: payload.is_daily_challenge ? todayIso : null,
      })
      .select('*')
      .single();

    if (quizErr || !quizRow) {
      throw new AppError(`Gagal menyimpan kuis: ${quizErr?.message}`, 500, 'DB_ERROR');
    }

    const questionsToInsert = aiQuiz.data.questions.map((q, index) => ({
      quiz_id: quizRow.id,
      user_id: userId,
      order_index: index + 1,
      question_type: q.question_type,
      question_text: q.question_text,
      options: q.options,
      correct_answer: q.correct_answer,
      explanation: q.explanation,
      topic_tag: q.topic_tag || payload.topic,
    }));

    const { data: insertedQuestions, error: qErr } = await req.supabase
      .from('quiz_questions')
      .insert(questionsToInsert)
      .select('id, quiz_id, order_index, question_type, question_text, options, topic_tag')
      .order('order_index', { ascending: true });

    if (qErr) {
      throw new AppError(`Gagal menyimpan soal kuis: ${qErr.message}`, 500, 'DB_ERROR');
    }

    res.status(201).json({
      quiz: {
        ...quizRow,
        questions: insertedQuestions ?? [],
      },
      model_used: aiQuiz.modelUsed,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// POST /api/ai/explain (Diagnostic explanation for wrong answers)
// ============================================================================

const explainInputSchema = z.object({
  subject: z.string().trim().min(1).max(100),
  topic: z.string().trim().max(160).optional(),
  question_text: z.string().trim().min(3).max(2000),
  user_answer: z.string().trim().max(500).default(''),
  correct_answer: z.string().trim().min(1).max(500),
  existing_explanation: z.string().trim().max(1500).optional(),
});

router.post('/explain', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res, next) => {
  try {
    const payload = explainInputSchema.parse(req.body);
    const result = await explainAnswer({
      student: toStudentContext(req),
      subject: payload.subject,
      topic: payload.topic,
      questionText: payload.question_text,
      userAnswer: payload.user_answer,
      correctAnswer: payload.correct_answer,
      existingExplanation: payload.existing_explanation,
    });

    res.json({
      explanation: result.data,
      model_used: result.modelUsed,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// POST /api/ai/flashcards
// ============================================================================

const flashcardInputSchema = z.object({
  subject: z.string().trim().min(1).max(100),
  topic: z.string().trim().min(2).max(160),
  source_text: z.string().trim().max(8000).optional(),
  count: z.number().int().min(3).max(16).default(8),
});

router.post(
  '/flashcards',
  requireAuth,
  aiLimiter,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.supabase || !req.user) {
        throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
      }
      const payload = flashcardInputSchema.parse(req.body);
      const userId = req.user.id;

      const aiCards = await generateFlashcards({
        student: toStudentContext(req),
        subject: payload.subject,
        topic: payload.topic,
        sourceText: payload.source_text,
        count: payload.count,
      });

      const deckId = randomUUID();
      const rows = aiCards.data.cards.map((card) => ({
        user_id: userId,
        deck_id: deckId,
        deck_title: aiCards.data.deck_title,
        subject: payload.subject,
        topic: payload.topic,
        front_text: card.front_text,
        back_text: card.back_text,
        hint: card.hint || null,
      }));

      const { data: savedCards, error } = await req.supabase
        .from('flashcards')
        .insert(rows)
        .select('*');

      if (error) {
        throw new AppError(`Gagal menyimpan flashcards: ${error.message}`, 500, 'DB_ERROR');
      }

      await recordStudyActivity({
        supabase: req.supabase,
        userId,
        subject: payload.subject,
        topic: payload.topic,
        activityType: 'flashcard',
        referenceId: deckId,
        durationMinutes: 5,
        incrementMaterial: true,
      });

      res.status(201).json({
        deck: {
          deck_id: deckId,
          deck_title: aiCards.data.deck_title,
          subject: payload.subject,
          topic: payload.topic,
          total_cards: savedCards?.length ?? 0,
          mastered_count: 0,
          cards: savedCards ?? [],
        },
        model_used: aiCards.modelUsed,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// POST /api/ai/learning-path
// ============================================================================

const learningPathInputSchema = z.object({
  subject: z.string().trim().min(1).max(100),
  goal: z.string().trim().min(3, 'Target pembelajaran wajib diisi').max(250),
  current_ability: z.string().trim().min(2).max(200).default('Pemula / Baru mulai'),
});

router.post(
  '/learning-path',
  requireAuth,
  aiLimiter,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.supabase || !req.user) {
        throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
      }
      const payload = learningPathInputSchema.parse(req.body);
      const userId = req.user.id;

      const aiPath = await generateLearningPath({
        student: toStudentContext(req),
        subject: payload.subject,
        goal: payload.goal,
        currentAbility: payload.current_ability,
      });

      await req.supabase.from('learning_progress').upsert(
        {
          user_id: userId,
          subject: payload.subject,
          topic: payload.goal.slice(0, 120),
          learning_path_data: aiPath.data,
          last_studied_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,subject,topic' }
      );

      await recordStudyActivity({
        supabase: req.supabase,
        userId,
        subject: payload.subject,
        topic: payload.goal,
        activityType: 'learning_path',
        durationMinutes: 4,
        incrementMaterial: true,
      });

      res.status(201).json({
        learning_path: aiPath.data,
        model_used: aiPath.modelUsed,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ============================================================================
// POST /api/ai/analyze-progress (Adaptive Learning)
// ============================================================================

router.post(
  '/analyze-progress',
  requireAuth,
  aiLimiter,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.supabase || !req.user) {
        throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
      }
      const userId = req.user.id;

      const [attemptsRes, progressRes, sessionsRes] = await Promise.all([
        req.supabase
          .from('quiz_attempts')
          .select('score, weak_topics, completed_at, quizzes(subject, topic, difficulty)')
          .eq('user_id', userId)
          .order('completed_at', { ascending: false })
          .limit(15),
        req.supabase
          .from('learning_progress')
          .select('subject, topic, avg_score, quizzes_taken, materials_studied, needs_review')
          .eq('user_id', userId)
          .order('last_studied_at', { ascending: false })
          .limit(20),
        req.supabase
          .from('study_sessions')
          .select('subject, activity_type, duration_minutes, session_date')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(25),
      ]);

      const attempts = attemptsRes.data ?? [];
      const progressRows = progressRes.data ?? [];
      const sessions = sessionsRes.data ?? [];

      if (attempts.length === 0 && progressRows.length === 0 && sessions.length === 0) {
        throw new AppError(
          'Belum ada aktivitas belajar atau hasil kuis yang cukup untuk dianalisis. Selesaikan minimal 1 kuis atau sesi belajar terlebih dahulu.',
          400,
          'INSUFFICIENT_DATA'
        );
      }

      const snapshot = JSON.stringify(
        {
          quiz_attempts: attempts,
          topic_progress: progressRows,
          recent_sessions: sessions,
        },
        null,
        2
      );

      const aiAnalysis = await analyzeProgress({
        student: toStudentContext(req),
        progressSnapshot: snapshot,
      });

      res.json({
        analysis: aiAnalysis.data,
        model_used: aiAnalysis.modelUsed,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
