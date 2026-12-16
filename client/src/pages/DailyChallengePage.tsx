import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Flame, Trophy, XCircle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../services/apiClient';
import type { Achievement, QuizAttempt, QuizRecord } from '../types';
import { POPULAR_SUBJECTS } from '../utils/constants';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Skeleton,
  cn,
  inputClassName,
} from '../components/ui/Primitives';

interface DailyChallengePayload {
  today_date: string;
  today_challenge: QuizRecord | null;
  today_attempt: QuizAttempt | null;
  history: Array<QuizAttempt & { challenge_date?: string | null }>;
  achievements: Achievement[];
}

export function DailyChallengePage() {
  const { profile } = useAuth();
  const subjectOptions = Array.from(
    new Set([...(profile?.preferred_subjects || []), ...POPULAR_SUBJECTS])
  );

  const [data, setData] = useState<DailyChallengePayload | null>(null);
  const [selectedSubject, setSelectedSubject] = useState(subjectOptions[0] || 'Matematika');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [startedAt, setStartedAt] = useState<number>(Date.now());

  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadChallenge = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DailyChallengePayload>('/api/daily-challenge');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat tantangan harian.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadChallenge();
  }, []);

  const handleStart = async () => {
    setError(null);
    setStarting(true);
    try {
      const res = await apiRequest<{ challenge: QuizRecord }>('/api/daily-challenge/start', {
        method: 'POST',
        body: JSON.stringify({ subject: selectedSubject }),
      });
      setData((prev) =>
        prev
          ? { ...prev, today_challenge: res.challenge }
          : {
              today_date: new Date().toISOString().slice(0, 10),
              today_challenge: res.challenge,
              today_attempt: null,
              history: [],
              achievements: [],
            }
      );
      setAnswers({});
      setStartedAt(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memulai tantangan hari ini.');
    } finally {
      setStarting(false);
    }
  };

  const handleSubmit = async () => {
    if (!data?.today_challenge) return;
    setError(null);
    setSubmitting(true);
    try {
      const durationSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      const res = await apiRequest<{ attempt: QuizAttempt }>('/api/daily-challenge/submit', {
        method: 'POST',
        body: JSON.stringify({
          quiz_id: data.today_challenge.id,
          answers,
          duration_seconds: durationSeconds,
        }),
      });
      setData((prev) =>
        prev
          ? {
              ...prev,
              today_attempt: res.attempt,
            }
          : prev
      );
      await loadChallenge();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirimkan jawaban tantangan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-[#262c36]">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Daily Challenge
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            3 soal singkat harian untuk melatih konsistensi dan membuka lencana pencapaian.
          </p>
        </div>
        <Badge variant="indigo">
          <Flame className="mr-1 h-3.5 w-3.5 text-amber-500" />
          Tanggal: {data?.today_date || new Date().toISOString().slice(0, 10)}
        </Badge>
      </div>

      {error && <Alert variant="error" message={error} onRetry={loadChallenge} />}

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Today's Challenge Area */}
          <Card className="p-5 lg:col-span-8">
            {data?.today_attempt ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-[#262c36]">
                  <div>
                    <Badge variant="success">Tantangan Hari Ini Selesai</Badge>
                    <h2 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {data.today_challenge?.title}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Benar {data.today_attempt.correct_count} dari {data.today_attempt.total_questions} soal
                    </p>
                  </div>
                  <p className="font-mono text-3xl font-bold text-indigo-600 dark:text-indigo-400">
                    {data.today_attempt.score}%
                  </p>
                </div>

                <div className="space-y-3">
                  {data.today_attempt.detailed_results.map((item, idx) => (
                    <div
                      key={item.question_id}
                      className="rounded-xl border border-slate-200 p-3.5 dark:border-[#262c36]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {idx + 1}. {item.question_text}
                        </p>
                        {item.is_correct ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                        ) : (
                          <XCircle className="h-5 w-5 shrink-0 text-red-500" />
                        )}
                      </div>
                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                        Jawabanmu: <strong>{item.user_answer || '(Kosong)'}</strong> · Kunci:{' '}
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          {item.correct_answer}
                        </strong>
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {item.explanation}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : data?.today_challenge?.questions?.length ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-[#262c36]">
                  <div>
                    <Badge variant="indigo">{data.today_challenge.subject}</Badge>
                    <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                      {data.today_challenge.title}
                    </h2>
                  </div>
                  <span className="font-mono text-xs text-slate-500">
                    {Object.keys(answers).length} / {data.today_challenge.questions.length} dijawab
                  </span>
                </div>

                <div className="space-y-4">
                  {data.today_challenge.questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="rounded-xl border border-slate-200 p-4 dark:border-[#262c36]"
                    >
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {idx + 1}. {q.question_text}
                      </p>
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {q.options.map((opt) => (
                          <button
                            type="button"
                            key={opt}
                            onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                            className={cn(
                              'rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors',
                              answers[q.id] === opt
                                ? 'border-indigo-500 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-100'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#30363d] dark:bg-[#0d1117] dark:text-slate-300'
                            )}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <Button onClick={handleSubmit} loading={submitting}>
                    Selesaikan Tantangan Hari Ini
                  </Button>
                </div>
              </div>
            ) : (
              <EmptyState
                icon={Trophy}
                title="Siap Mengambil Tantangan Hari Ini?"
                description="Pilih mata pelajaran di bawah lalu kerjakan 3 soal singkat untuk menjaga ritme belajarmu setiap hari."
                action={
                  <div className="flex flex-col items-center gap-3 sm:flex-row">
                    <select
                      value={selectedSubject}
                      onChange={(e) => setSelectedSubject(e.target.value)}
                      className={cn(inputClassName, 'w-52')}
                    >
                      {subjectOptions.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <Button onClick={handleStart} loading={starting}>
                      Mulai Tantangan
                    </Button>
                  </div>
                }
              />
            )}
          </Card>

          {/* Achievements & History */}
          <div className="space-y-6 lg:col-span-4">
            <Card className="p-5">
              <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Award className="h-4 w-4 text-amber-500" />
                Lencana Pencapaian
              </h2>
              {!data?.achievements?.length ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Belum ada lencana terbuka. Selesaikan tantangan hari ini untuk membuka pencapaian pertamamu!
                </p>
              ) : (
                <div className="space-y-2.5">
                  {data.achievements.map((badge) => (
                    <div
                      key={badge.id}
                      className="rounded-lg border border-slate-200 p-3 dark:border-[#262c36]"
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {badge.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {badge.description}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Riwayat Tantangan
              </h2>
              {!data?.history?.length ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Belum ada riwayat tantangan harian.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.history.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-[#262c36]"
                    >
                      <div>
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {item.subject}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.challenge_date || new Date(item.completed_at).toLocaleDateString('id-ID')}
                        </p>
                      </div>
                      <Badge variant={item.score >= 70 ? 'success' : 'warning'}>
                        {item.score}%
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
