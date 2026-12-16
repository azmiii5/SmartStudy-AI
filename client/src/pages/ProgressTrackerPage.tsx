import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Award,
  BarChart3,
  BookOpen,
  Clock,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../services/apiClient';
import type { ProgressAnalytics, ProgressOverview } from '../types';
import { Alert, Button, Card, EmptyState, Skeleton } from '../components/ui/Primitives';

export function ProgressTrackerPage() {
  const [overview, setOverview] = useState<ProgressOverview | null>(null);
  const [analytics, setAnalytics] = useState<ProgressAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, an] = await Promise.all([
        apiRequest<ProgressOverview>('/api/progress'),
        apiRequest<ProgressAnalytics>('/api/progress/analytics'),
      ]);
      setOverview(ov);
      setAnalytics(an);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data perkembangan belajar.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4 dark:border-[#262c36]">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Progress Tracker
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Pantau grafik nilai kuis, durasi belajar, mata pelajaran terkuat, dan topik yang perlu ditingkatkan.
        </p>
      </div>

      {error && <Alert variant="error" message={error} onRetry={loadData} />}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Total Waktu Belajar</span>
                <Clock className="h-4 w-4 text-indigo-500" />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">
                {overview?.total_study_minutes ?? 0} mnt
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Hari ini: {overview?.today_study_minutes ?? 0} / {overview?.daily_target_minutes ?? 45} mnt
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Materi Dipelajari</span>
                <BookOpen className="h-4 w-4 text-indigo-500" />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">
                {overview?.total_materials_studied ?? 0}
              </p>
              <p className="mt-1 text-xs text-slate-500">Dokumen, ringkasan & topik</p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Mata Pelajaran Terkuat</span>
                <Award className="h-4 w-4 text-emerald-500" />
              </div>
              <p className="mt-2 truncate text-lg font-semibold text-slate-900 dark:text-slate-100">
                {analytics?.strongest_subject?.subject || '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {analytics?.strongest_subject
                  ? `Rata-rata ${analytics.strongest_subject.avg_score}%`
                  : 'Belum ada data nilai kuis'}
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Rata-Rata Nilai Kuis</span>
                <TrendingUp className="h-4 w-4 text-indigo-500" />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">
                {overview?.average_quiz_score !== null && overview?.average_quiz_score !== undefined
                  ? `${overview.average_quiz_score}%`
                  : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {overview?.total_quizzes_completed ?? 0} kuis diselesaikan
              </p>
            </Card>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Grafik Nilai Kuis
              </h2>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                Tren skor dari percobaan kuis terbarumu
              </p>

              {!analytics?.quiz_score_trend?.length ? (
                <EmptyState
                  icon={TrendingUp}
                  title="Belum ada data nilai kuis"
                  description="Kerjakan kuis latihan atau tantangan harian untuk melihat perkembangan nilaimu dari waktu ke waktu."
                />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={analytics.quiz_score_trend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7280' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#6b7280' }} unit="%" />
                      <Tooltip formatter={(val: number) => [`${val}%`, 'Nilai']} />
                      <Line
                        type="monotone"
                        dataKey="score"
                        stroke="#4f46e5"
                        strokeWidth={2}
                        dot={{ r: 3.5, fill: '#4f46e5' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card className="p-5">
              <h2 className="mb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Waktu Belajar Mingguan
              </h2>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                Total menit belajar per hari selama 7 hari terakhir
              </p>

              {!analytics?.study_time_by_day?.some((d) => d.minutes > 0) ? (
                <EmptyState
                  icon={BarChart3}
                  title="Belum ada catatan durasi belajar"
                  description="Aktivitasmu di Tutor, Rangkuman, Kuis, dan Flashcards akan tercatat otomatis sebagai durasi belajar."
                />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.study_time_by_day}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7280' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} unit="m" />
                      <Tooltip formatter={(val: number) => [`${val} menit`, 'Durasi']} />
                      <Bar dataKey="minutes" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          {/* Per Subject & Needs Review */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Performa per Mata Pelajaran
              </h2>
              {!analytics?.subject_performance?.length ? (
                <p className="text-xs text-slate-500">Belum ada mata pelajaran yang tercatat.</p>
              ) : (
                <div className="space-y-3">
                  {analytics.subject_performance.map((s) => (
                    <div
                      key={s.subject}
                      className="rounded-lg border border-slate-200 p-3 dark:border-[#262c36]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {s.subject}
                        </span>
                        <span className="font-mono text-xs text-slate-500">
                          {s.quizzes_taken > 0 ? `Rata-rata ${s.avg_score}%` : 'Belum ada kuis'} ·{' '}
                          {s.total_minutes} mnt
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#21262d]">
                        <div
                          className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500"
                          style={{ width: `${s.mastery_level}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <AlertCircle className="h-4 w-4 text-amber-500" />
                Materi yang Perlu Ditingkatkan
              </h2>
              {!analytics?.topics_to_improve?.length ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Belum ada topik yang tertinggal atau di bawah target penguasaan (70%).
                </p>
              ) : (
                <div className="space-y-2.5">
                  {analytics.topics_to_improve.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-lg border border-amber-200/80 bg-amber-50/40 p-3 dark:border-amber-900/60 dark:bg-amber-950/20"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {item.topic}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.subject} · Rata-rata {item.avg_score}%
                        </p>
                      </div>
                      <Link to="/tutor">
                        <Button size="sm" variant="secondary">
                          Pelajari Ulang
                        </Button>
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
