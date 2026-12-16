import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { validatePdfBuffer } from '../utils/pdfExtractor.js';
import { getAiConfig } from '../config/aiConfig.js';
import { askTutor, generateQuiz } from '../services/aiService.js';

describe('SmartStudy AI Server API & Security', () => {
  const app = createApp();

  it('GET /api/health returns service status without leaking secrets', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body).toHaveProperty('supabaseConfigured');
    expect(res.body).toHaveProperty('openRouterConfigured');
    expect(JSON.stringify(res.body)).not.toContain('OPENROUTER_API_KEY');
  });

  it('returns 404 on unknown endpoints', async () => {
    const res = await request(app).get('/api/unknown-route');
    expect(res.status).toBe(404);
  });

  it('blocks unauthenticated access to private AI, study, and progress routes', async () => {
    const endpoints = [
      { method: 'post' as const, path: '/api/ai/chat' },
      { method: 'post' as const, path: '/api/ai/summary' },
      { method: 'post' as const, path: '/api/ai/quiz' },
      { method: 'get' as const, path: '/api/study/plans' },
      { method: 'get' as const, path: '/api/progress' },
    ];

    for (const ep of endpoints) {
      const res = await request(app)[ep.method](ep.path).send({});
      expect([401, 503]).toContain(res.status);
    }
  });
});

describe('PDF Validation & Security Rules', () => {
  it('rejects empty buffers and non-PDF file headers', () => {
    expect(() => validatePdfBuffer(Buffer.alloc(0), 'application/pdf')).toThrow();
    expect(() =>
      validatePdfBuffer(Buffer.from('<html>not a pdf</html>'), 'application/pdf')
    ).toThrow(/bukan dokumen PDF/);
  });

  it('rejects non-PDF mimetypes and oversized PDFs (> 10 MB)', () => {
    const validHeader = Buffer.from('%PDF-1.7 sample content');
    expect(() => validatePdfBuffer(validHeader, 'image/png')).toThrow(/Hanya file bertipe PDF/);

    const oversized = Buffer.alloc(10 * 1024 * 1024 + 10);
    oversized.write('%PDF-');
    expect(() => validatePdfBuffer(oversized, 'application/pdf')).toThrow(/10 MB/);
  });

  it('accepts valid PDF header within size limit', () => {
    const valid = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj');
    expect(() => validatePdfBuffer(valid, 'application/pdf')).not.toThrow();
  });
});

describe('AI Service Configuration & Provider Resilience', () => {
  const originalKey = process.env.OPENROUTER_API_KEY;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env.OPENROUTER_API_KEY = originalKey;
  });

  it('provides configurable model list per feature', () => {
    const cfg = getAiConfig('quiz');
    expect(cfg.models.length).toBeGreaterThanOrEqual(1);
    expect(cfg.maxTokens).toBeGreaterThan(0);
  });

  it('throws friendly Indonesian error when OpenRouter returns HTTP 429 rate limit', async () => {
    const { env } = await import('../config/env.js');
    const prevKey = env.openRouterApiKey;
    env.openRouterApiKey = 'sk-or-test-key-1234567890';

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Rate limit exceeded' } }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await expect(
      askTutor({
        student: { educationLevel: 'SMA', gradeLevel: 'Kelas 11' },
        subject: 'Fisika',
        explanationStyle: 'sederhana',
        history: [],
        question: 'Jelaskan Hukum Newton 2',
        stream: false,
      })
    ).rejects.toThrow(/rate limit/i);

    expect(fetchSpy).toHaveBeenCalled();
    env.openRouterApiKey = prevKey;
  });

  it('parses and validates structured quiz JSON from OpenRouter', async () => {
    const { env } = await import('../config/env.js');
    const prevKey = env.openRouterApiKey;
    env.openRouterApiKey = 'sk-or-test-key-1234567890';

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          model: 'openrouter/free',
          choices: [
            {
              message: {
                content: `\`\`\`json
{
  "title": "Kuis Aljabar Dasar",
  "questions": [
    {
      "question_type": "multiple_choice",
      "question_text": "Berapakah nilai x pada persamaan 2x + 4 = 10?",
      "options": ["2", "3", "4", "5"],
      "correct_answer": "3",
      "explanation": "2x = 10 - 4 = 6, sehingga x = 3.",
      "topic_tag": "Persamaan Linear"
    }
  ]
}
\`\`\``,
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const quiz = await generateQuiz({
      student: { educationLevel: 'SMP', gradeLevel: 'Kelas 8' },
      subject: 'Matematika',
      topic: 'Persamaan Linear',
      difficulty: 'mudah',
      questionCount: 1,
      questionType: 'multiple_choice',
    });

    expect(quiz.data.title).toBe('Kuis Aljabar Dasar');
    expect(quiz.data.questions).toHaveLength(1);
    expect(quiz.data.questions[0].correct_answer).toBe('3');
    env.openRouterApiKey = prevKey;
  });
});
