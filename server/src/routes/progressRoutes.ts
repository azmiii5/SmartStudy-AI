import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordStudyActivity } from '../services/activityService.js';

const router = Router();

function calculateStreakDays(sessionDates: string[]): number {
  if (sessionDates.length === 0) return 0;
  const unique = new Set(sessionDates);
  const cursor = new Date();
  const todayIso = cursor.toISOString().slice(0, 10);

  if (!unique.has(todayIso)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  let streak = 0;
  while (unique.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

router.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user || !req.userProfile) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }
    const userId = req.user.id;
    const todayIso = new Date().toISOString().slice(0, 10);

    const [
      materialsRes,
      attemptsRes,
      sessionsRes,
      progressRes,
      achievementsRes,
      plansRes,
    ] = await Promise.all([
      req.supabase
        .from('study_materials')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId),
      req.supabase
        .from('quiz_attempts')
        .select('score')
        .eq('user_id', userId),
      req.supabase
        .from('study_sessions')
        .select('id, subject, activity_type, duration_minutes, score, session_date, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(100),
      req.supabase
        .from('learning_progress')
        .select('subject, topic, avg_score, needs_review, mastery_level')
        .eq('user_id', userId)
        .order('last_studied_at', { ascending: false }),
      req.supabase
        .from('achievements')
        .select('*')
        .eq('user_id', userId)
        .order('unlocked_at', { ascending: false }),
      req.supabase
        .from('study_plans')
        .select('id, title, subject, scheduled_date')
        .eq('user_id', userId)
        .neq('status', 'completed')
        .order('scheduled_date', { ascending: true })
        .limit(3),
    ]);

    const attempts = attemptsRes.data ?? [];
    const totalQuizzes = attempts.length;
    const avgScore =
      totalQuizzes > 0
        ? Number(
            (
              attempts.reduce((sum, item) => sum + Number(item.score ?? 0), 0) / totalQuizzes
            ).toFixed(1)
          )
        : null;

    const sessions = sessionsRes.data ?? [];
    const todayMinutes = sessions
      .filter((s) => s.session_date === todayIso)
      .reduce((sum, s) => sum + Number(s.duration_minutes ?? 0), 0);
    const totalMinutes = sessions.reduce((sum, s) => sum + Number(s.duration_minutes ?? 0), 0);
    const streakDays = calculateStreakDays(sessions.map((s) => s.session_date));

    const recommendations: Array<{
      title: string;
      subject: string;
      reason: string;
      route: string;
    }> = [];

    const weakTopics = (progressRes.data ?? []).filter((p) => p.needs_review);
    for (const item of weakTopics.slice(0, 2)) {
      recommendations.push({
        title: `Ulas kembali: ${item.topic}`,
        subject: item.subject,
        reason: `Rata-rata nilai ${Number(item.avg_score).toFixed(0)}% di ${item.subject}. Latih kembali lewat AI Tutor atau kuis.`,
        route: '/tutor',
      });
    }

    for (const plan of plansRes.data ?? []) {
      if (recommendations.length >= 4) break;
      recommendations.push({
        title: plan.title,
        subject: plan.subject,
        reason: `Jadwal belajar aktif (${plan.scheduled_date}).`,
        route: '/planner',
      });
    }

    if (recommendations.length === 0 && req.userProfile.preferred_subjects.length > 0) {
      const mainSubject = req.userProfile.preferred_subjects[0];
      recommendations.push(
        {
          title: `Mulai diskusi ${mainSubject} dengan AI Tutor`,
          subject: mainSubject,
          reason: 'Sesuai minat mata pelajaran di profil belajarmu.',
          route: '/tutor',
        },
        {
          title: `Buat kuis latihan ${mainSubject}`,
          subject: mainSubject,
          reason: 'Ukur pemahaman awalmu dengan soal adaptif.',
          route: '/quiz',
        }
      );
    }

    res.json({
      total_materials_studied: materialsRes.count ?? 0,
      total_quizzes_completed: totalQuizzes,
      average_quiz_score: avgScore,
      today_study_minutes: todayMinutes,
      daily_target_minutes: req.userProfile.daily_target_minutes,
      total_study_minutes: totalMinutes,
      streak_days: streakDays,
      recent_activities: sessions.slice(0, 8),
      next_recommendations: recommendations.slice(0, 4),
      achievements: achievementsRes.data ?? [],
    });
  } catch (err) {
    next(err);
  }
});

router.get('/analytics', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }
    const userId = req.user.id;

    const [attemptsRes, sessionsRes, progressRes] = await Promise.all([
      req.supabase
        .from('quiz_attempts')
        .select('id, score, completed_at, quizzes(title, subject)')
        .eq('user_id', userId)
        .order('completed_at', { ascending: true })
        .limit(20),
      req.supabase
        .from('study_sessions')
        .select('session_date, duration_minutes')
        .eq('user_id', userId)
        .order('session_date', { ascending: false })
        .limit(120),
      req.supabase
        .from('learning_progress')
        .select('*')
        .eq('user_id', userId),
    ]);

    const quizScoreTrend = (attemptsRes.data ?? []).map((attempt, index) => {
      const quizObj = Array.isArray(attempt.quizzes) ? attempt.quizzes[0] : attempt.quizzes;
      const dateObj = new Date(attempt.completed_at);
      return {
        date: attempt.completed_at,
        label: `#${index + 1} ${dateObj.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })}`,
        score: Number(attempt.score),
        subject: (quizObj as { subject?: string } | null)?.subject || 'Kuis',
      };
    });

    // Build last 7 days map
    const dayTotals = new Map<string, number>();
    for (const s of sessionsRes.data ?? []) {
      dayTotals.set(
        s.session_date,
        (dayTotals.get(s.session_date) ?? 0) + Number(s.duration_minutes ?? 0)
      );
    }

    const studyTimeByDay: Array<{ date: string; label: string; minutes: number }> = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - offset);
      const iso = d.toISOString().slice(0, 10);
      studyTimeByDay.push({
        date: iso,
        label: d.toLocaleDateString('id-ID', { weekday: 'short' }),
        minutes: dayTotals.get(iso) ?? 0,
      });
    }

    // Aggregate per subject
    const subjectMap = new Map<
      string,
      {
        subject: string;
        quizzes_taken: number;
        score_sum: number;
        materials_studied: number;
        total_minutes: number;
        mastery_sum: number;
        topics_count: number;
        needs_review: boolean;
      }
    >();

    for (const row of progressRes.data ?? []) {
      const current = subjectMap.get(row.subject) ?? {
        subject: row.subject,
        quizzes_taken: 0,
        score_sum: 0,
        materials_studied: 0,
        total_minutes: 0,
        mastery_sum: 0,
        topics_count: 0,
        needs_review: false,
      };
      current.quizzes_taken += row.quizzes_taken ?? 0;
      current.score_sum += Number(row.avg_score ?? 0) * (row.quizzes_taken ?? 0);
      current.materials_studied += row.materials_studied ?? 0;
      current.total_minutes += row.total_study_minutes ?? 0;
      current.mastery_sum += Number(row.mastery_level ?? 0);
      current.topics_count += 1;
      current.needs_review = current.needs_review || Boolean(row.needs_review);
      subjectMap.set(row.subject, current);
    }

    const subjectPerformance = Array.from(subjectMap.values()).map((s) => ({
      subject: s.subject,
      avg_score: s.quizzes_taken > 0 ? Number((s.score_sum / s.quizzes_taken).toFixed(1)) : 0,
      quizzes_taken: s.quizzes_taken,
      materials_studied: s.materials_studied,
      total_minutes: s.total_minutes,
      mastery_level: Math.round(s.mastery_sum / Math.max(1, s.topics_count)),
      needs_review: s.needs_review,
    }));

    const quizzedSubjects = subjectPerformance
      .filter((s) => s.quizzes_taken > 0)
      .sort((a, b) => b.avg_score - a.avg_score);

    const strongestSubject = quizzedSubjects[0]
      ? { subject: quizzedSubjects[0].subject, avg_score: quizzedSubjects[0].avg_score }
      : null;

    const topicsToImprove = (progressRes.data ?? [])
      .filter((row) => row.needs_review || (row.quizzes_taken > 0 && Number(row.avg_score) < 70))
      .map((row) => ({
        subject: row.subject,
        topic: row.topic,
        avg_score: Number(row.avg_score),
      }));

    res.json({
      quiz_score_trend: quizScoreTrend,
      study_time_by_day: studyTimeByDay,
      subject_performance: subjectPerformance,
      strongest_subject: strongestSubject,
      topics_to_improve: topicsToImprove,
    });
  } catch (err) {
    next(err);
  }
});

const sessionLogSchema = z.object({
  subject: z.string().trim().min(1).max(100),
  topic: z.string().trim().max(150).optional(),
  activity_type: z.enum([
    'tutor',
    'summary',
    'quiz',
    'flashcard',
    'learning_path',
    'planner',
    'daily_challenge',
  ]),
  duration_minutes: z.number().int().min(1).max(240).default(5),
  score: z.number().min(0).max(100).optional(),
});

router.post('/session', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    if (!req.supabase || !req.user) {
      throw new AppError('Sesi tidak valid', 401, 'UNAUTHORIZED');
    }
    const payload = sessionLogSchema.parse(req.body);
    await recordStudyActivity({
      supabase: req.supabase,
      userId: req.user.id,
      subject: payload.subject,
      topic: payload.topic,
      activityType: payload.activity_type,
      durationMinutes: payload.duration_minutes,
      score: payload.score ?? null,
    });
    res.status(201).json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
