import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { generateQuiz } from '../services/aiService.js';
import { recordStudyActivity } from '../services/activityService.js';

const router = Router();

function normalizeAnswer(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

router.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const userId = req.user.id;
    const todayIso = new Date().toISOString().slice(0, 10);

    const [todayQuizRes, historyRes, achievementsRes] = await Promise.all([
      req.supabase
        .from('quizzes')
        .select('*')
        .eq('user_id', userId)
        .eq('is_daily_challenge', true)
        .eq('challenge_date', todayIso)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      req.supabase
        .from('quiz_attempts')
        .select('*, quizzes!inner(title, subject, topic, is_daily_challenge, challenge_date)')
        .eq('user_id', userId)
        .eq('quizzes.is_daily_challenge', true)
        .order('completed_at', { ascending: false })
        .limit(20),
      req.supabase
        .from('achievements')
        .select('*')
        .eq('user_id', userId)
        .order('unlocked_at', { ascending: false }),
    ]);

    let todayQuiz = todayQuizRes.data ?? null;
    let todayAttempt = null;

    if (todayQuiz) {
      const [{ data: questions }, { data: attempt }] = await Promise.all([
        req.supabase
          .from('quiz_questions')
          .select('id, quiz_id, order_index, question_type, question_text, options, topic_tag')
          .eq('quiz_id', todayQuiz.id)
          .eq('user_id', userId)
          .order('order_index', { ascending: true }),
        req.supabase
          .from('quiz_attempts')
          .select('*')
          .eq('quiz_id', todayQuiz.id)
          .eq('user_id', userId)
          .order('completed_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      todayQuiz = {
        ...todayQuiz,
        questions: questions ?? [],
      };
      todayAttempt = attempt ?? null;
    }

    const history = (historyRes.data ?? []).map((row) => {
      const qObj = Array.isArray(row.quizzes) ? row.quizzes[0] : row.quizzes;
      const meta = qObj as { title?: string; subject?: string; challenge_date?: string } | null;
      return {
        ...row,
        quiz_title: meta?.title || 'Tantangan Harian',
        subject: meta?.subject || 'Umum',
        challenge_date: meta?.challenge_date || null,
      };
    });

    res.json({
      today_date: todayIso,
      today_challenge: todayQuiz,
      today_attempt: todayAttempt,
      history,
      achievements: achievementsRes.data ?? [],
    });
  } catch (err) {
    next(err);
  }
});

const startChallengeSchema = z.object({
  subject: z.string().trim().max(100).optional(),
});

router.post('/start', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user || !req.userProfile) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const userId = req.user.id;
    const todayIso = new Date().toISOString().slice(0, 10);
    const body = startChallengeSchema.parse(req.body ?? {});

    // Return existing challenge if already created today
    const { data: existing } = await req.supabase
      .from('quizzes')
      .select('*')
      .eq('user_id', userId)
      .eq('is_daily_challenge', true)
      .eq('challenge_date', todayIso)
      .maybeSingle();

    if (existing) {
      const { data: questions } = await req.supabase
        .from('quiz_questions')
        .select('id, quiz_id, order_index, question_type, question_text, options, topic_tag')
        .eq('quiz_id', existing.id)
        .eq('user_id', userId)
        .order('order_index', { ascending: true });

      res.json({
        challenge: { ...existing, questions: questions ?? [] },
      });
      return;
    }

    const chosenSubject =
      body.subject ||
      req.userProfile.preferred_subjects[0] ||
      'Pengetahuan Umum & Logika';

    const aiQuiz = await generateQuiz({
      student: {
        fullName: req.userProfile.full_name,
        educationLevel: req.userProfile.education_level,
        gradeLevel: req.userProfile.grade_level,
        preferredSubjects: req.userProfile.preferred_subjects,
      },
      subject: chosenSubject,
      topic: `Tantangan Harian ${chosenSubject}`,
      difficulty: 'sedang',
      questionCount: 3,
      questionType: 'multiple_choice',
    });

    const { data: quizRow, error: quizErr } = await req.supabase
      .from('quizzes')
      .insert({
        user_id: userId,
        title: `Daily Challenge · ${todayIso}`,
        subject: chosenSubject,
        topic: aiQuiz.data.title,
        difficulty: 'sedang',
        question_type: 'multiple_choice',
        question_count: aiQuiz.data.questions.length,
        is_daily_challenge: true,
        challenge_date: todayIso,
      })
      .select('*')
      .single();

    if (quizErr || !quizRow) {
      throw new AppError(`Gagal membuat tantangan harian: ${quizErr?.message}`, 500, 'DB_ERROR');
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
      topic_tag: q.topic_tag || chosenSubject,
    }));

    const { data: insertedQuestions, error: qErr } = await req.supabase
      .from('quiz_questions')
      .insert(questionsToInsert)
      .select('id, quiz_id, order_index, question_type, question_text, options, topic_tag')
      .order('order_index', { ascending: true });

    if (qErr) {
      throw new AppError(`Gagal menyimpan soal tantangan: ${qErr.message}`, 500, 'DB_ERROR');
    }

    res.status(201).json({
      challenge: {
        ...quizRow,
        questions: insertedQuestions ?? [],
      },
    });
  } catch (err) {
    next(err);
  }
});

const submitChallengeSchema = z.object({
  quiz_id: z.string().uuid(),
  answers: z.record(z.string(), z.string()),
  duration_seconds: z.number().int().min(0).max(3600).default(0),
});

router.post('/submit', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }

    const { quiz_id, answers, duration_seconds } = submitChallengeSchema.parse(req.body);
    const userId = req.user.id;

    const { data: quiz } = await req.supabase
      .from('quizzes')
      .select('*')
      .eq('id', quiz_id)
      .eq('user_id', userId)
      .eq('is_daily_challenge', true)
      .maybeSingle();

    if (!quiz) {
      throw new AppError('Tantangan harian tidak ditemukan.', 404, 'NOT_FOUND');
    }

    const { data: questions } = await req.supabase
      .from('quiz_questions')
      .select('*')
      .eq('quiz_id', quiz_id)
      .eq('user_id', userId)
      .order('order_index', { ascending: true });

    if (!questions || questions.length === 0) {
      throw new AppError('Soal tantangan tidak ditemukan.', 404, 'NOT_FOUND');
    }

    let correctCount = 0;
    const weakTopics = new Set<string>();
    const detailedResults = questions.map((q) => {
      const userAnswer = (answers[q.id] ?? '').trim();
      const isCorrect = normalizeAnswer(userAnswer) === normalizeAnswer(q.correct_answer);
      if (isCorrect) correctCount += 1;
      else weakTopics.add(q.topic_tag || quiz.subject);
      return {
        question_id: q.id,
        question_text: q.question_text,
        question_type: q.question_type,
        user_answer: userAnswer,
        correct_answer: q.correct_answer,
        is_correct: isCorrect,
        explanation: q.explanation,
        topic_tag: q.topic_tag || quiz.subject,
      };
    });

    const score = Number(((correctCount / questions.length) * 100).toFixed(2));
    const { data: attempt, error: attemptErr } = await req.supabase
      .from('quiz_attempts')
      .insert({
        quiz_id,
        user_id: userId,
        answers,
        detailed_results: detailedResults,
        score,
        correct_count: correctCount,
        total_questions: questions.length,
        weak_topics: Array.from(weakTopics),
        duration_seconds,
      })
      .select('*')
      .single();

    if (attemptErr) {
      throw new AppError(`Gagal menyimpan hasil tantangan: ${attemptErr.message}`, 500, 'DB_ERROR');
    }

    await recordStudyActivity({
      supabase: req.supabase,
      userId,
      subject: quiz.subject,
      topic: quiz.topic,
      activityType: 'daily_challenge',
      referenceId: attempt.id,
      durationMinutes: Math.max(2, Math.round(duration_seconds / 60) || 3),
      score,
    });

    res.status(201).json({ attempt });
  } catch (err) {
    next(err);
  }
});

export default router;
