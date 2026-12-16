export type EducationLevel = 'SD' | 'SMP' | 'SMA' | 'SMK' | 'Perguruan Tinggi';

export type ExplanationStyle = 'sederhana' | 'detail' | 'bertahap' | 'dengan_contoh';

export type QuizDifficulty = 'mudah' | 'sedang' | 'sulit';

export type QuizQuestionType = 'multiple_choice' | 'true_false' | 'short_answer' | 'mixed';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  education_level: EducationLevel | string;
  grade_level: string;
  preferred_subjects: string[];
  daily_target_minutes: number;
  created_at?: string;
  updated_at?: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  title: string;
  subject: string | null;
  explanation_style: ExplanationStyle;
  education_level: string | null;
  grade_level: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  explanation_style?: ExplanationStyle;
  created_at: string;
}

export interface SummaryTerm {
  term: string;
  definition: string;
}

export interface SummaryRecord {
  id: string;
  material_id: string | null;
  title: string;
  subject: string | null;
  short_summary: string;
  full_summary: string;
  key_points: string[];
  key_terms: SummaryTerm[];
  conclusion: string;
  created_at: string;
  source_filename?: string | null;
}

export interface QuizQuestion {
  id: string;
  quiz_id: string;
  order_index: number;
  question_type: 'multiple_choice' | 'true_false' | 'short_answer';
  question_text: string;
  options: string[];
  correct_answer?: string;
  explanation?: string;
  topic_tag?: string | null;
}

export interface QuizRecord {
  id: string;
  title: string;
  subject: string;
  topic: string;
  difficulty: QuizDifficulty;
  question_type: QuizQuestionType;
  question_count: number;
  is_daily_challenge: boolean;
  challenge_date?: string | null;
  created_at: string;
  questions?: QuizQuestion[];
}

export interface QuizDetailedResult {
  question_id: string;
  question_text: string;
  question_type: string;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  explanation: string;
  topic_tag?: string;
}

export interface QuizAttempt {
  id: string;
  quiz_id: string;
  quiz_title?: string;
  subject?: string;
  topic?: string;
  score: number;
  correct_count: number;
  total_questions: number;
  weak_topics: string[];
  detailed_results: QuizDetailedResult[];
  ai_feedback?: string | null;
  duration_seconds: number;
  completed_at: string;
}

export interface FlashcardItem {
  id: string;
  deck_id: string;
  deck_title: string;
  subject: string;
  topic: string;
  front_text: string;
  back_text: string;
  hint?: string | null;
  is_mastered: boolean;
  review_count: number;
  last_reviewed_at?: string | null;
  created_at: string;
}

export interface FlashcardDeck {
  deck_id: string;
  deck_title: string;
  subject: string;
  topic: string;
  total_cards: number;
  mastered_count: number;
  cards: FlashcardItem[];
  created_at: string;
}

export interface StudyPlan {
  id: string;
  title: string;
  subject: string;
  topic?: string | null;
  scheduled_date: string;
  start_time?: string | null;
  duration_minutes: number;
  daily_target_minutes?: number;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'in_progress' | 'completed';
  notes?: string | null;
  completed_at?: string | null;
  created_at: string;
}

export interface LearningPathStep {
  step_number: number;
  title: string;
  level: 'Dasar' | 'Menengah' | 'Lanjutan';
  description: string;
  key_concepts: string[];
  estimated_minutes: number;
  practice_task: string;
}

export interface LearningPath {
  subject: string;
  goal: string;
  overview: string;
  steps: LearningPathStep[];
}

export interface AdaptiveAnalysis {
  summary: string;
  strengths: string[];
  weak_areas: Array<{
    subject: string;
    topic: string;
    reason: string;
    recommended_action: string;
  }>;
  recommended_difficulty: QuizDifficulty;
  recommended_materials: Array<{
    title: string;
    subject: string;
    focus: string;
    activity: 'tutor' | 'summary' | 'quiz' | 'flashcard';
  }>;
  practice_suggestions: string[];
}

export interface Achievement {
  id: string;
  badge_code: string;
  title: string;
  description: string;
  category: string;
  unlocked_at: string;
}

export interface ProgressOverview {
  total_materials_studied: number;
  total_quizzes_completed: number;
  average_quiz_score: number | null;
  today_study_minutes: number;
  daily_target_minutes: number;
  total_study_minutes: number;
  streak_days: number;
  recent_activities: Array<{
    id: string;
    subject: string;
    activity_type: string;
    duration_minutes: number;
    score?: number | null;
    created_at: string;
  }>;
  next_recommendations: Array<{
    title: string;
    subject: string;
    reason: string;
    route: string;
  }>;
  achievements: Achievement[];
}

export interface ProgressAnalytics {
  quiz_score_trend: Array<{
    date: string;
    label: string;
    score: number;
    subject: string;
  }>;
  study_time_by_day: Array<{
    date: string;
    label: string;
    minutes: number;
  }>;
  subject_performance: Array<{
    subject: string;
    avg_score: number;
    quizzes_taken: number;
    materials_studied: number;
    total_minutes: number;
    mastery_level: number;
    needs_review: boolean;
  }>;
  strongest_subject: {
    subject: string;
    avg_score: number;
  } | null;
  topics_to_improve: Array<{
    subject: string;
    topic: string;
    avg_score: number;
  }>;
}
