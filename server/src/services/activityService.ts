import type { SupabaseClient } from '@supabase/supabase-js';

export type ActivityType =
  | 'tutor'
  | 'summary'
  | 'quiz'
  | 'flashcard'
  | 'learning_path'
  | 'planner'
  | 'daily_challenge';

interface RecordStudyActivityInput {
  supabase: SupabaseClient;
  userId: string;
  subject: string;
  topic?: string;
  activityType: ActivityType;
  referenceId?: string;
  durationMinutes?: number;
  score?: number | null;
  incrementMaterial?: boolean;
}

const BADGE_DEFINITIONS = [
  {
    code: 'FIRST_STEP',
    title: 'Langkah Pertama',
    description: 'Menyelesaikan aktivitas belajar pertama di SmartStudy AI.',
    category: 'milestone',
  },
  {
    code: 'QUIZ_STARTER',
    title: 'Penakluk Kuis',
    description: 'Menyelesaikan kuis latihan pertama.',
    category: 'quiz',
  },
  {
    code: 'HIGH_ACHIEVER',
    title: 'Skor Gemilang',
    description: 'Meraih nilai 85% atau lebih pada sebuah kuis.',
    category: 'quiz',
  },
  {
    code: 'SUMMARY_MASTER',
    title: 'Pembaca Cerdas',
    description: 'Membuat 3 rangkuman materi pelajaran.',
    category: 'summary',
  },
  {
    code: 'DAILY_WARRIOR',
    title: 'Pejuang Harian',
    description: 'Menyelesaikan tantangan belajar harian pertama.',
    category: 'challenge',
  },
  {
    code: 'STREAK_3',
    title: 'Konsisten 3 Hari',
    description: 'Belajar aktif selama 3 hari berbeda.',
    category: 'streak',
  },
];

async function unlockAchievementIfNew(
  supabase: SupabaseClient,
  userId: string,
  badgeCode: string
) {
  const badge = BADGE_DEFINITIONS.find((b) => b.code === badgeCode);
  if (!badge) return;

  await supabase.from('achievements').upsert(
    {
      user_id: userId,
      badge_code: badge.code,
      title: badge.title,
      description: badge.description,
      category: badge.category,
    },
    { onConflict: 'user_id,badge_code', ignoreDuplicates: true }
  );
}

export async function recordStudyActivity({
  supabase,
  userId,
  subject,
  topic,
  activityType,
  referenceId,
  durationMinutes = 5,
  score = null,
  incrementMaterial = false,
}: RecordStudyActivityInput): Promise<void> {
  const safeSubject = subject.trim() || 'Umum';
  const safeTopic = (topic || safeSubject).trim();
  const safeDuration = Math.max(1, Math.min(240, Math.round(durationMinutes)));
  const todayStr = new Date().toISOString().slice(0, 10);

  await supabase.from('study_sessions').insert({
    user_id: userId,
    subject: safeSubject,
    activity_type: activityType,
    reference_id: referenceId ?? null,
    duration_minutes: safeDuration,
    score: score ?? null,
    session_date: todayStr,
  });

  // Update or insert learning_progress for (user_id, subject, topic)
  const { data: existing } = await supabase
    .from('learning_progress')
    .select('*')
    .eq('user_id', userId)
    .eq('subject', safeSubject)
    .eq('topic', safeTopic)
    .maybeSingle();

  const prevQuizzes = existing?.quizzes_taken ?? 0;
  const prevAvg = Number(existing?.avg_score ?? 0);
  const prevMaterials = existing?.materials_studied ?? 0;
  const prevMinutes = existing?.total_study_minutes ?? 0;

  let nextQuizzes = prevQuizzes;
  let nextAvg = prevAvg;
  if (score !== null && score !== undefined) {
    nextQuizzes = prevQuizzes + 1;
    nextAvg = Number(((prevAvg * prevQuizzes + score) / nextQuizzes).toFixed(2));
  }

  const nextMaterials = incrementMaterial ? prevMaterials + 1 : prevMaterials;
  const nextMinutes = prevMinutes + safeDuration;
  const masteryScore =
    nextQuizzes > 0
      ? Math.min(100, Math.round(nextAvg * 0.75 + Math.min(25, nextMaterials * 5 + nextMinutes / 4)))
      : Math.min(100, Math.round(Math.min(60, nextMaterials * 15 + nextMinutes / 2)));

  await supabase.from('learning_progress').upsert(
    {
      user_id: userId,
      subject: safeSubject,
      topic: safeTopic,
      mastery_level: masteryScore,
      quizzes_taken: nextQuizzes,
      avg_score: nextAvg,
      materials_studied: nextMaterials,
      total_study_minutes: nextMinutes,
      needs_review: nextQuizzes > 0 && nextAvg < 70,
      last_studied_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,subject,topic' }
  );

  // Evaluate milestone achievements safely
  await unlockAchievementIfNew(supabase, userId, 'FIRST_STEP');

  if (activityType === 'quiz' || activityType === 'daily_challenge') {
    await unlockAchievementIfNew(supabase, userId, 'QUIZ_STARTER');
    if (score !== null && score >= 85) {
      await unlockAchievementIfNew(supabase, userId, 'HIGH_ACHIEVER');
    }
  }

  if (activityType === 'daily_challenge') {
    await unlockAchievementIfNew(supabase, userId, 'DAILY_WARRIOR');
  }

  if (activityType === 'summary') {
    const { count } = await supabase
      .from('summaries')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId);
    if ((count ?? 0) >= 3) {
      await unlockAchievementIfNew(supabase, userId, 'SUMMARY_MASTER');
    }
  }

  const { data: sessionDates } = await supabase
    .from('study_sessions')
    .select('session_date')
    .eq('user_id', userId)
    .order('session_date', { ascending: false })
    .limit(60);

  if (sessionDates) {
    const uniqueDays = new Set(sessionDates.map((r) => r.session_date));
    if (uniqueDays.size >= 3) {
      await unlockAchievementIfNew(supabase, userId, 'STREAK_3');
    }
  }
}
