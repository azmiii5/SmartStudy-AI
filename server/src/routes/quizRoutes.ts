import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordStudyActivity } from '../services/activityService.js';

const router = Router();

const submitQuizSchema = z.object({
  answers: z.record(z.string(), z.string()),
  duration_seconds: z.number().int().min(0).max(14400).default(0),
});

function normalizeAnswer(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

router.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const { data, error } = await req.supabase
      .from('quizzes')
      .select('*')
      .eq('user_id', req.user.id)
      .eq('is_daily_challenge', false)
      .order('created_at', { ascending: false })
      .limit(40);

    if (error) {
      throw new AppError(`Gagal memuat daftar kuis: ${error.message}`, 500, 'DB_ERROR');
    }

    res.json({ quizzes: data ?? [] });
  } catch (err) {
    next(err);
  }
});

router.get('/attempts/history', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const { data, error } = await req.supabase
      .from('quiz_attempts')
      .select('*, quizzes(title, subject, topic, is_daily_challenge)')
      .eq('user_id', req.user.id)
      .order('completed_at', { ascending: false })
      .limit(50);

    if (error) {
      throw new AppError(`Gagal memuat riwayat kuis: ${error.message}`, 500, 'DB_ERROR');
    }

    const attempts = (data ?? []).map((row) => {
      const qObj = Array.isArray(row.quizzes) ? row.quizzes[0] : row.quizzes;
      const meta = qObj as { title?: string; subject?: string; topic?: string } | null;
      return {
        ...row,
        quiz_title: meta?.title || 'Kuis Latihan',
        subject: meta?.subject || 'Umum',
        topic: meta?.topic || '',
      };
    });

    res.json({ attempts });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const { data: quiz, error: quizErr } = await req.supabase
      .from('quizzes')
      .select('*')
      .eq('id', req.params.id)
      .eq('user_id', req.user.id)
      .maybeSingle();

    if (quizErr) {
      throw new AppError(`Gagal memuat kuis: ${quizErr.message}`, 500, 'DB_ERROR');
    }
    if (!quiz) {
      throw new AppError('Kuis tidak ditemukan.', 404, 'NOT_FOUND');
    }

    const { data: questions, error: qErr } = await req.supabase
      .from('quiz_questions')
      .select('id, quiz_id, order_index, question_type, question_text, options, topic_tag')
      .eq('quiz_id', quiz.id)
      .eq('user_id', req.user.id)
      .order('order_index', { ascending: true });

    if (qErr) {
      throw new AppError(`Gagal memuat soal kuis: ${qErr.message}`, 500, 'DB_ERROR');
    }

    res.json({
      quiz: {
        ...quiz,
        questions: questions ?? [],
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/submit', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const { answers, duration_seconds } = submitQuizSchema.parse(req.body);
    const quizId = req.params.id;

    const { data: quiz, error: quizErr } = await req.supabase
      .from('quizzes')
      .select('*')
      .eq('id', quizId)
      .eq('user_id', req.user.id)
      .maybeSingle();

    if (quizErr || !quiz) {
      throw new AppError('Kuis tidak ditemukan.', 404, 'NOT_FOUND');
    }

    const { data: questions, error: qErr } = await req.supabase
      .from('quiz_questions')
      .select('*')
      .eq('quiz_id', quizId)
      .eq('user_id', req.user.id)
      .order('order_index', { ascending: true });

    if (qErr || !questions || questions.length === 0) {
      throw new AppError('Soal kuis tidak ditemukan.', 404, 'NOT_FOUND');
    }

    let correctCount = 0;
    const weakTopicsSet = new Set<string>();

    const detailedResults = questions.map((q) => {
      const userAnswer = (answers[q.id] ?? '').trim();
      const isCorrect = normalizeAnswer(userAnswer) === normalizeAnswer(q.correct_answer);
      if (isCorrect) {
        correctCount += 1;
      } else {
        weakTopicsSet.add(q.topic_tag || quiz.topic);
      }

      return {
        question_id: q.id,
        question_text: q.question_text,
        question_type: q.question_type,
        user_answer: userAnswer,
        correct_answer: q.correct_answer,
        is_correct: isCorrect,
        explanation: q.explanation,
        topic_tag: q.topic_tag || quiz.topic,
      };
    });

    const totalQuestions = questions.length;
    const score = Number(((correctCount / totalQuestions) * 100).toFixed(2));
    const weakTopics = Array.from(weakTopicsSet);

    const { data: attempt, error: attemptErr } = await req.supabase
      .from('quiz_attempts')
      .insert({
        quiz_id: quizId,
        user_id: req.user.id,
        answers,
        detailed_results: detailedResults,
        score,
        correct_count: correctCount,
        total_questions: totalQuestions,
        weak_topics: weakTopics,
        duration_seconds,
      })
      .select('*')
      .single();

    if (attemptErr) {
      throw new AppError(`Gagal menyimpan hasil kuis: ${attemptErr.message}`, 500, 'DB_ERROR');
    }

    const estimatedMinutes = Math.max(2, Math.round(duration_seconds / 60) || totalQuestions);
    await recordStudyActivity({
      supabase: req.supabase,
      userId: req.user.id,
      subject: quiz.subject,
      topic: quiz.topic,
      activityType: quiz.is_daily_challenge ? 'daily_challenge' : 'quiz',
      referenceId: attempt.id,
      durationMinutes: estimatedMinutes,
      score,
      incrementMaterial: false,
    });

    res.status(201).json({
      attempt: {
        ...attempt,
        quiz_title: quiz.title,
        subject: quiz.subject,
        topic: quiz.topic,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const { error } = await req.supabase
      .from('quizzes')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user.id);

    if (error) {
      throw new AppError(`Gagal menghapus kuis: ${error.message}`, 500, 'DB_ERROR');
    }

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
