import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookCheck,
  Brain,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import type { AdaptiveAnalysis, ProgressAnalytics } from '../types';
import { Alert, Badge, Button, Card, EmptyState, Skeleton } from '../components/ui/Primitives';

const ACTIVITY_ROUTES: Record<string, string> = {
  tutor: '/tutor',
  summary: '/summary',
  quiz: '/quiz',
  flashcard: '/flashcards',
};

export function AdaptiveLearningPage() {
  const [analytics, setAnalytics] = useState<ProgressAnalytics | null>(null);
  const [analysis, setAnalysis] = useState<AdaptiveAnalysis | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<ProgressAnalytics>('/api/progress/analytics')
      .then(setAnalytics)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Gagal memuat data performa belajar.')
      )
      .finally(() => setLoadingStats(false));
  }, []);

  const handleRunAnalysis = async () => {
    setError(null);
    setAnalyzing(true);
    try {
      const res = await apiRequest<{ analysis: AdaptiveAnalysis }>('/api/ai/analyze-progress', {
        method: 'POST',
      });
      setAnalysis(res.analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menganalisis progres belajar.');
    } finally {
      setAnalyzing(false);
    }
  };

  const hasActivity = Boolean(
    analytics &&
      (analytics.subject_performance.length > 0 || analytics.quiz_score_trend.length > 0)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center dark:border-[#262c36]">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Adaptive Learning
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Analisis personal berbasis riwayat kuis, penguasaan materi, dan topik yang perlu diperkuat.
          </p>
        </div>

        <Button onClick={handleRunAnalysis} loading={analyzing} disabled={!hasActivity}>
          <Sparkles className="h-4 w-4" />
          {analyzing ? 'Menganalisis Riwayat...' : 'Analisis Performa dengan AI'}
        </Button>
      </div>

      {error && <Alert variant="error" message={error} />}

      {loadingStats ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : !hasActivity ? (
        <EmptyState
          icon={Brain}
          title="Belum ada data belajar untuk dianalisis"
          description="Selesaikan minimal 1 kuis latihan atau sesi materi terlebih dahulu agar mesin Adaptive Learning bisa membaca kekuatan dan area lemahmu secara nyata."
          action={
            <div className="flex gap-2">
              <Link to="/quiz">
                <Button size="sm">Kerjakan Kuis</Button>
              </Link>
              <Link to="/tutor">
                <Button size="sm" variant="secondary">
                  Buka AI Tutor
                </Button>
              </Link>
            </div>
          }
        />
      ) : (
        <>
          {/* Current Subject Mastery Snapshot */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {analytics?.subject_performance.map((subj) => (
              <Card key={subj.subject} className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {subj.subject}
                  </span>
                  <Badge variant={subj.needs_review ? 'warning' : 'success'}>
                    {subj.needs_review ? 'Perlu Ulasan' : 'Baik'}
                  </Badge>
                </div>
                <div className="mt-3 flex items-baseline justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Penguasaan: {subj.mastery_level}%</span>
                  <span className="font-mono">
                    {subj.quizzes_taken > 0 ? `Nilai ${subj.avg_score}%` : `${subj.materials_studied} materi`}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#21262d]">
                  <div
                    className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500"
                    style={{ width: `${subj.mastery_level}%` }}
                  />
                </div>
              </Card>
            ))}
          </div>

          {!analysis ? (
            <Card className="p-6 text-center">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Data belajarmu siap dianalisis oleh AI.
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Klik tombol &ldquo;Analisis Performa dengan AI&rdquo; di atas untuk mendapatkan rekomendasi tingkat kesulitan, materi prioritas, dan latihan tambahan personal.
              </p>
            </Card>
          ) : (
            <div className="space-y-6">
              <Card className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Evaluasi AI Tutor Adaptif
                  </h2>
                  <Badge variant="indigo">
                    Level Soal Disarankan: {analysis.recommended_difficulty}
                  </Badge>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {analysis.summary}
                </p>
              </Card>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <Card className="p-5">
                  <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    Kekuatan Belajarmu
                  </h3>
                  {analysis.strengths.length === 0 ? (
                    <p className="text-xs text-slate-500">Terus kumpulkan hasil kuis untuk memetakan kekuatanmu.</p>
                  ) : (
                    <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                      {analysis.strengths.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card className="p-5">
                  <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    Topik yang Perlu Dipelajari Kembali
                  </h3>
                  {analysis.weak_areas.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Tidak ada topik kritis yang tertinggal saat ini.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {analysis.weak_areas.map((area, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-amber-200/70 bg-amber-50/40 p-3 dark:border-amber-900/60 dark:bg-amber-950/20"
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {area.subject} · {area.topic}
                          </p>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                            {area.reason}
                          </p>
                          <p className="mt-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                            Aksi: {area.recommended_action}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>

              <Card className="p-5">
                <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <BookCheck className="h-4 w-4 text-indigo-500" />
                  Rekomendasi Materi & Latihan Tambahan
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {analysis.recommended_materials.map((item, idx) => (
                    <Link
                      key={idx}
                      to={ACTIVITY_ROUTES[item.activity] || '/tutor'}
                      className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-3.5 transition-colors hover:border-indigo-300 hover:bg-indigo-50/30 dark:border-[#262c36] dark:hover:border-indigo-700"
                    >
                      <div>
                        <Badge variant="indigo">{item.subject}</Badge>
                        <p className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {item.focus}
                        </p>
                      </div>
                      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
                    </Link>
                  ))}
                </div>

                <div className="mt-4 border-t border-slate-200 pt-4 dark:border-[#262c36]">
                  <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Saran Strategi Latihan:
                  </p>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    {analysis.practice_suggestions.map((tip, idx) => (
                      <li key={idx}>• {tip}</li>
                    ))}
                  </ul>
                </div>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
