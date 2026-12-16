-- SmartStudy AI — Supabase PostgreSQL Schema & RLS Policies
-- Compatible with PostgreSQL 15+ / Supabase

create extension if not exists pgcrypto;

create schema if not exists private;

-- ============================================================================
-- Helper Triggers
-- ============================================================================

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 1. profiles
-- ============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default 'Pelajar',
  avatar_url text,
  education_level text not null default 'SMA'
    check (education_level in ('SD', 'SMP', 'SMA', 'SMK', 'Perguruan Tinggi')),
  grade_level text not null default 'Kelas 10',
  preferred_subjects text[] not null default '{}',
  daily_target_minutes integer not null default 45
    check (daily_target_minutes >= 10 and daily_target_minutes <= 480),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Automatically provision profile row when a user registers via Supabase Auth
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subjects text[];
begin
  if jsonb_typeof(new.raw_user_meta_data->'preferred_subjects') = 'array' then
    select coalesce(array_agg(elem), '{}')
    into v_subjects
    from jsonb_array_elements_text(new.raw_user_meta_data->'preferred_subjects') as elem;
  else
    v_subjects := '{}';
  end if;

  insert into public.profiles (
    id,
    email,
    full_name,
    education_level,
    grade_level,
    preferred_subjects
  )
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'Pelajar'), '@', 1)),
    case
      when (new.raw_user_meta_data->>'education_level') in ('SD', 'SMP', 'SMA', 'SMK', 'Perguruan Tinggi')
        then new.raw_user_meta_data->>'education_level'
      else 'SMA'
    end,
    coalesce(new.raw_user_meta_data->>'grade_level', 'Kelas 10'),
    coalesce(v_subjects, '{}')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke execute on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ============================================================================
-- 2. conversations
-- ============================================================================

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subject text,
  explanation_style text not null default 'sederhana'
    check (explanation_style in ('sederhana', 'detail', 'bertahap', 'dengan_contoh')),
  education_level text,
  grade_level text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists conversations_user_id_updated_idx
  on public.conversations (user_id, updated_at desc);

drop trigger if exists conversations_updated_at on public.conversations;
create trigger conversations_updated_at
  before update on public.conversations
  for each row execute function public.handle_updated_at();

alter table public.conversations enable row level security;

drop policy if exists "conversations_select_own" on public.conversations;
create policy "conversations_select_own" on public.conversations
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "conversations_insert_own" on public.conversations;
create policy "conversations_insert_own" on public.conversations
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "conversations_update_own" on public.conversations;
create policy "conversations_update_own" on public.conversations
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "conversations_delete_own" on public.conversations;
create policy "conversations_delete_own" on public.conversations
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 3. messages
-- ============================================================================

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  explanation_style text,
  tokens_used integer,
  created_at timestamptz not null default now()
);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at asc);

create index if not exists messages_user_id_idx
  on public.messages (user_id);

alter table public.messages enable row level security;

drop policy if exists "messages_select_own" on public.messages;
create policy "messages_select_own" on public.messages
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "messages_insert_own" on public.messages;
create policy "messages_insert_own" on public.messages
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "messages_delete_own" on public.messages;
create policy "messages_delete_own" on public.messages
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 4. study_materials
-- ============================================================================

create table if not exists public.study_materials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subject text,
  source_type text not null check (source_type in ('text', 'pdf', 'ai_tutor', 'learning_path')),
  original_filename text,
  storage_path text,
  file_size_bytes bigint,
  content_text text,
  page_count integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists study_materials_user_created_idx
  on public.study_materials (user_id, created_at desc);

drop trigger if exists study_materials_updated_at on public.study_materials;
create trigger study_materials_updated_at
  before update on public.study_materials
  for each row execute function public.handle_updated_at();

alter table public.study_materials enable row level security;

drop policy if exists "study_materials_select_own" on public.study_materials;
create policy "study_materials_select_own" on public.study_materials
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "study_materials_insert_own" on public.study_materials;
create policy "study_materials_insert_own" on public.study_materials
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "study_materials_update_own" on public.study_materials;
create policy "study_materials_update_own" on public.study_materials
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "study_materials_delete_own" on public.study_materials;
create policy "study_materials_delete_own" on public.study_materials
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 5. summaries
-- ============================================================================

create table if not exists public.summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  material_id uuid references public.study_materials(id) on delete set null,
  title text not null,
  subject text,
  short_summary text not null,
  full_summary text not null,
  key_points jsonb not null default '[]'::jsonb,
  key_terms jsonb not null default '[]'::jsonb,
  conclusion text not null,
  created_at timestamptz not null default now()
);

create index if not exists summaries_user_created_idx
  on public.summaries (user_id, created_at desc);

create index if not exists summaries_material_id_idx
  on public.summaries (material_id);

alter table public.summaries enable row level security;

drop policy if exists "summaries_select_own" on public.summaries;
create policy "summaries_select_own" on public.summaries
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "summaries_insert_own" on public.summaries;
create policy "summaries_insert_own" on public.summaries
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "summaries_delete_own" on public.summaries;
create policy "summaries_delete_own" on public.summaries
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 6. quizzes
-- ============================================================================

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subject text not null,
  topic text not null,
  difficulty text not null check (difficulty in ('mudah', 'sedang', 'sulit')),
  question_type text not null check (question_type in ('multiple_choice', 'true_false', 'short_answer', 'mixed')),
  question_count integer not null check (question_count >= 1 and question_count <= 30),
  is_daily_challenge boolean not null default false,
  challenge_date date,
  created_at timestamptz not null default now()
);

create index if not exists quizzes_user_created_idx
  on public.quizzes (user_id, created_at desc);

create index if not exists quizzes_daily_challenge_idx
  on public.quizzes (user_id, is_daily_challenge, challenge_date);

alter table public.quizzes enable row level security;

drop policy if exists "quizzes_select_own" on public.quizzes;
create policy "quizzes_select_own" on public.quizzes
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "quizzes_insert_own" on public.quizzes;
create policy "quizzes_insert_own" on public.quizzes
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "quizzes_delete_own" on public.quizzes;
create policy "quizzes_delete_own" on public.quizzes
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 7. quiz_questions
-- ============================================================================

create table if not exists public.quiz_questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  order_index integer not null,
  question_type text not null check (question_type in ('multiple_choice', 'true_false', 'short_answer')),
  question_text text not null,
  options jsonb not null default '[]'::jsonb,
  correct_answer text not null,
  explanation text not null,
  topic_tag text,
  created_at timestamptz not null default now()
);

create index if not exists quiz_questions_quiz_order_idx
  on public.quiz_questions (quiz_id, order_index asc);

create index if not exists quiz_questions_user_id_idx
  on public.quiz_questions (user_id);

alter table public.quiz_questions enable row level security;

drop policy if exists "quiz_questions_select_own" on public.quiz_questions;
create policy "quiz_questions_select_own" on public.quiz_questions
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "quiz_questions_insert_own" on public.quiz_questions;
create policy "quiz_questions_insert_own" on public.quiz_questions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "quiz_questions_delete_own" on public.quiz_questions;
create policy "quiz_questions_delete_own" on public.quiz_questions
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 8. quiz_attempts
-- ============================================================================

create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  detailed_results jsonb not null default '[]'::jsonb,
  score numeric(5,2) not null check (score >= 0 and score <= 100),
  correct_count integer not null default 0,
  total_questions integer not null default 0,
  weak_topics text[] not null default '{}',
  ai_feedback text,
  duration_seconds integer not null default 0,
  completed_at timestamptz not null default now()
);

create index if not exists quiz_attempts_user_completed_idx
  on public.quiz_attempts (user_id, completed_at desc);

create index if not exists quiz_attempts_quiz_id_idx
  on public.quiz_attempts (quiz_id);

alter table public.quiz_attempts enable row level security;

drop policy if exists "quiz_attempts_select_own" on public.quiz_attempts;
create policy "quiz_attempts_select_own" on public.quiz_attempts
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "quiz_attempts_insert_own" on public.quiz_attempts;
create policy "quiz_attempts_insert_own" on public.quiz_attempts
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- ============================================================================
-- 9. flashcards
-- ============================================================================

create table if not exists public.flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  deck_id uuid not null,
  deck_title text not null,
  subject text not null,
  topic text not null,
  front_text text not null,
  back_text text not null,
  hint text,
  is_mastered boolean not null default false,
  review_count integer not null default 0,
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists flashcards_user_deck_idx
  on public.flashcards (user_id, deck_id, created_at asc);

alter table public.flashcards enable row level security;

drop policy if exists "flashcards_select_own" on public.flashcards;
create policy "flashcards_select_own" on public.flashcards
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "flashcards_insert_own" on public.flashcards;
create policy "flashcards_insert_own" on public.flashcards
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "flashcards_update_own" on public.flashcards;
create policy "flashcards_update_own" on public.flashcards
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "flashcards_delete_own" on public.flashcards;
create policy "flashcards_delete_own" on public.flashcards
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 10. study_plans
-- ============================================================================

create table if not exists public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subject text not null,
  topic text,
  scheduled_date date not null,
  start_time time,
  duration_minutes integer not null default 30 check (duration_minutes >= 5 and duration_minutes <= 600),
  daily_target_minutes integer default 45,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed')),
  notes text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists study_plans_user_date_idx
  on public.study_plans (user_id, scheduled_date asc);

drop trigger if exists study_plans_updated_at on public.study_plans;
create trigger study_plans_updated_at
  before update on public.study_plans
  for each row execute function public.handle_updated_at();

alter table public.study_plans enable row level security;

drop policy if exists "study_plans_select_own" on public.study_plans;
create policy "study_plans_select_own" on public.study_plans
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "study_plans_insert_own" on public.study_plans;
create policy "study_plans_insert_own" on public.study_plans
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "study_plans_update_own" on public.study_plans;
create policy "study_plans_update_own" on public.study_plans
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "study_plans_delete_own" on public.study_plans;
create policy "study_plans_delete_own" on public.study_plans
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 11. study_sessions
-- ============================================================================

create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null,
  activity_type text not null
    check (activity_type in ('tutor', 'summary', 'quiz', 'flashcard', 'learning_path', 'planner', 'daily_challenge')),
  reference_id uuid,
  duration_minutes integer not null default 5 check (duration_minutes >= 1 and duration_minutes <= 600),
  score numeric(5,2),
  session_date date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists study_sessions_user_date_idx
  on public.study_sessions (user_id, session_date desc, created_at desc);

alter table public.study_sessions enable row level security;

drop policy if exists "study_sessions_select_own" on public.study_sessions;
create policy "study_sessions_select_own" on public.study_sessions
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "study_sessions_insert_own" on public.study_sessions;
create policy "study_sessions_insert_own" on public.study_sessions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- ============================================================================
-- 12. learning_progress
-- ============================================================================

create table if not exists public.learning_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null,
  topic text not null,
  mastery_level numeric(5,2) not null default 0 check (mastery_level >= 0 and mastery_level <= 100),
  quizzes_taken integer not null default 0,
  avg_score numeric(5,2) not null default 0,
  materials_studied integer not null default 0,
  total_study_minutes integer not null default 0,
  needs_review boolean not null default false,
  learning_path_data jsonb,
  last_studied_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, subject, topic)
);

create index if not exists learning_progress_user_subject_idx
  on public.learning_progress (user_id, subject);

drop trigger if exists learning_progress_updated_at on public.learning_progress;
create trigger learning_progress_updated_at
  before update on public.learning_progress
  for each row execute function public.handle_updated_at();

alter table public.learning_progress enable row level security;

drop policy if exists "learning_progress_select_own" on public.learning_progress;
create policy "learning_progress_select_own" on public.learning_progress
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "learning_progress_insert_own" on public.learning_progress;
create policy "learning_progress_insert_own" on public.learning_progress
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "learning_progress_update_own" on public.learning_progress;
create policy "learning_progress_update_own" on public.learning_progress
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ============================================================================
-- 13. achievements
-- ============================================================================

create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  badge_code text not null,
  title text not null,
  description text not null,
  category text not null default 'milestone',
  unlocked_at timestamptz not null default now(),
  unique (user_id, badge_code)
);

create index if not exists achievements_user_unlocked_idx
  on public.achievements (user_id, unlocked_at desc);

alter table public.achievements enable row level security;

drop policy if exists "achievements_select_own" on public.achievements;
create policy "achievements_select_own" on public.achievements
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "achievements_insert_own" on public.achievements;
create policy "achievements_insert_own" on public.achievements
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- ============================================================================
-- Supabase Storage Bucket & Policies (PDF Materials)
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('study-materials', 'study-materials', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

drop policy if exists "study_materials_storage_select" on storage.objects;
create policy "study_materials_storage_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'study-materials'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "study_materials_storage_insert" on storage.objects;
create policy "study_materials_storage_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'study-materials'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "study_materials_storage_update" on storage.objects;
create policy "study_materials_storage_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'study-materials'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'study-materials'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "study_materials_storage_delete" on storage.objects;
create policy "study_materials_storage_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'study-materials'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
