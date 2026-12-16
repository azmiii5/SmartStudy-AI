import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  Flame,
  HelpCircle,
  MessageSquare,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../services/apiClient';
import type { ProgressAnalytics, ProgressOverview } from '../types';
import { ACTIVITY_LABELS } from '../utils/constants';
import { Alert, Badge, Button, Card, EmptyState, Skeleton } from '../components/ui/Primitives';

export function DashboardPage() {
  const { profile } = useAuth();
  const [overview, setOverview] = useState<ProgressOverview | null>(null);
  const [analytics, setAnalytics] = useState<ProgressAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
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
      setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan belajar.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const targetMinutes = overview?.daily_target_minutes || profile?.daily_target_minutes || 45;
  const todayMinutes = overview?.today_study_minutes || 0;
  const targetPct = Math.min(100, Math.round((todayMinutes / Math.max(1, targetMinutes)) * 100));

  const greetingHour = new Date().getHours();
  const greetingText =
    greetingHour < 11
      ? 'Selamat pagi'
      : greetingHour < 15
      ? 'Selamat siang'
      : greetingHour < 18
      ? 'Selamat sore'
      : 'Selamat malam';

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center dark:border-[#262c36]">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {greetingText}, {profile?.full_name || 'Pelajar'}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {profile?.education_level} · {profile?.grade_level}
            {profile?.preferred_subjects?.length
              ? ` · Fokus: ${profile.preferred_subjects.slice(0, 3).join(', ')}`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/tutor">
            <Button size="sm">
              <MessageSquare className="h-3.5 w-3.5" />
              Tanya AI Tutor
            </Button>
          </Link>
          <Link to="/summary">
            <Button size="sm" variant="secondary">
              <FileText className="h-3.5 w-3.5" />
              Buat Rangkuman
            </Button>
          </Link>
          <Link to="/daily-challenge">
            <Button size="sm" variant="secondary">
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              Tantangan Harian
            </Button>
          </Link>
        </div>
      </div>

      {error && <Alert variant="error" message={error} onRetry={loadDashboard} />}

      {/* KPI Metrics */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((idx) => (
            <Skeleton key={idx} className="h-28 w-full" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Materi Dipelajari</span>
              <BookOpen className="h-4 w-4 text-indigo-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {overview?.total_materials_studied ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Rangkuman, tutor & jalur belajar
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Kuis Dikerjakan</span>
              <HelpCircle className="h-4 w-4 text-indigo-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {overview?.total_quizzes_completed ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Termasuk tantangan harian
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Rata-rata Nilai</span>
              <TrendingUp className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {overview?.average_quiz_score !== null && overview?.average_quiz_score !== undefined
                ? `${overview.average_quiz_score}%`
                : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {overview?.total_quizzes_completed
                ? 'Dari seluruh percobaan kuis'
                : 'Belum ada kuis yang diselesaikan'}
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Target Belajar Harian</span>
              <Target className="h-4 w-4 text-indigo-500" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {todayMinutes}
                <span className="text-sm font-normal text-slate-500"> / {targetMinutes} mnt</span>
              </p>
              <Badge variant={targetPct >= 100 ? 'success' : 'indigo'}>{targetPct}%</Badge>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#21262d]">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-500"
                style={{ width: `${targetPct}%` }}
              />
            </div>
          </Card>
        </div>
      )}

      {/* Charts + Recommendations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Perkembangan Waktu & Nilai Belajar
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aktivitas belajar 7 hari terakhir (menit per hari)
              </p>
            </div>
            <Link
              to="/progress"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              Detail analitik <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {loading ? (
            <Skeleton className="h-60 w-full" />
          ) : !analytics?.study_time_by_day?.some((d) => d.minutes > 0) ? (
            <EmptyState
              icon={Clock}
              title="Belum ada catatan waktu belajar"
              description="Mulai sesi di AI Tutor, buat rangkuman, atau kerjakan kuis pertama agar grafik perkembanganmu terisi otomatis dari aktivitas nyata."
              action={
                <Link to="/tutor">
                  <Button size="sm">Mulai Belajar Sekarang</Button>
                </Link>
              }
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics.study_time_by_day}>
                  <defs>
                    <linearGradient id="studyTimeFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} unit="m" />
                  <Tooltip
                    formatter={(value: number) => [`${value} menit`, 'Durasi Belajar']}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '8px',
                      border: '1px solid #e5e7eb',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="minutes"
                    stroke="#4f46e5"
                    strokeWidth={2}
                    fill="url(#studyTimeFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {/* Next Recommendations */}
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Rekomendasi Berikutnya
            </h2>
            <Badge variant="indigo">Personal</Badge>
          </div>

          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : overview?.next_recommendations?.length ? (
            <div className="space-y-2.5">
              {overview.next_recommendations.map((rec, idx) => (
                <Link
                  key={idx}
                  to={rec.route}
                  className="block rounded-lg border border-slate-200 p-3 transition-colors hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-[#30363d] dark:hover:border-indigo-700 dark:hover:bg-indigo-950/20"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {rec.title}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{rec.reason}</p>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={CheckCircle2}
              title="Siap memulai"
              description="Pilih salah satu mata pelajaran favoritmu di AI Tutor atau buat kuis untuk mendapatkan rekomendasi belajar adaptif."
            />
          )}
        </Card>
      </div>

      {/* Recent Activity & Achievements */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Aktivitas Terakhir
          </h2>
          {loading ? (
            <div className="space-y-2.5">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : overview?.recent_activities?.length ? (
            <ul className="divide-y divide-slate-100 dark:divide-[#262c36]">
              {overview.recent_activities.map((item) => (
                <li key={item.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <p className="font-medium text-slate-800 dark:text-slate-200">
                      {ACTIVITY_LABELS[item.activity_type] || item.activity_type} · {item.subject}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {new Date(item.created_at).toLocaleString('id-ID', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.score !== null && item.score !== undefined && (
                      <Badge variant="indigo">{item.score}%</Badge>
                    )}
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      {item.duration_minutes} mnt
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Clock}
              title="Belum ada aktivitas terbaru"
              description="Setiap rangkuman, kuis, flashcards, atau sesi AI Tutor yang kamu selesaikan akan tercatat di sini."
            />
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Pencapaian & Streak
            </h2>
            <Badge variant="neutral">Streak: {overview?.streak_days ?? 0} hari</Badge>
          </div>
          {loading ? (
            <Skeleton className="h-28 w-full" />
          ) : overview?.achievements?.length ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {overview.achievements.map((badge) => (
                <div
                  key={badge.id}
                  className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 dark:border-[#30363d]"
                >
                  <Award className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {badge.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {badge.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={Award}
              title="Belum ada lencana terbuka"
              description="Selesaikan kuis, rangkuman, atau tantangan harian pertamamu untuk membuka pencapaian belajar."
            />
          )}
        </Card>
      </div>
    </div>
  );
}
