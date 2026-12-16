import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Compass, HelpCircle, MessageSquare } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../services/apiClient';
import type { LearningPath } from '../types';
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

interface SavedLearningPathItem {
  id: string;
  subject: string;
  topic: string;
  learning_path_data: LearningPath;
  updated_at: string;
}

export function LearningPathPage() {
  const { profile } = useAuth();
  const subjectOptions = Array.from(
    new Set([...(profile?.preferred_subjects || []), ...POPULAR_SUBJECTS])
  );

  const [subject, setSubject] = useState(subjectOptions[0] || 'Matematika');
  const [goal, setGoal] = useState('');
  const [currentAbility, setCurrentAbility] = useState('Memahami konsep dasar, perlu latihan bertahap');

  const [savedPaths, setSavedPaths] = useState<SavedLearningPathItem[]>([]);
  const [activePath, setActivePath] = useState<LearningPath | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPaths = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ learning_paths: SavedLearningPathItem[] }>(
        '/api/learning-paths'
      );
      setSavedPaths(res.learning_paths);
      if (res.learning_paths.length > 0 && !activePath) {
        setActivePath(res.learning_paths[0].learning_path_data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat jalur belajar.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPaths();
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (goal.trim().length < 3) {
      setError('Masukkan target pembelajaran minimal 3 karakter.');
      return;
    }

    setGenerating(true);
    try {
      const res = await apiRequest<{ learning_path: LearningPath }>('/api/ai/learning-path', {
        method: 'POST',
        body: JSON.stringify({
          subject,
          goal: goal.trim(),
          current_ability: currentAbility.trim(),
        }),
      });
      setActivePath(res.learning_path);
      setGoal('');
      await loadPaths();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyusun learning path.');
    } finally {
      setGenerating(false);
    }
  };

  const levelBadgeVariant = (level: string) => {
    if (level === 'Dasar') return 'success';
    if (level === 'Menengah') return 'indigo';
    return 'warning';
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-4">
          <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Susun Learning Path
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Kurikulum personal bertahap dari dasar hingga lanjutan sesuai jenjang {profile?.education_level || 'SMA'}.
          </p>

          <form onSubmit={handleGenerate} className="mt-4 space-y-3.5">
            {error && <Alert variant="error" message={error} />}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Mata Pelajaran
              </label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className={inputClassName}
              >
                {subjectOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Target Pembelajaran
              </label>
              <input
                type="text"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="Contoh: Menguasai Kalkulus Dasar untuk Ujian"
                className={inputClassName}
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Kemampuan Saat Ini
              </label>
              <textarea
                rows={3}
                value={currentAbility}
                onChange={(e) => setCurrentAbility(e.target.value)}
                className={inputClassName}
              />
            </div>

            <Button type="submit" loading={generating} className="w-full">
              {generating ? 'Merancang Kurikulum...' : 'Buat Learning Path'}
            </Button>
          </form>

          {savedPaths.length > 0 && (
            <div className="mt-6 border-t border-slate-200 pt-4 dark:border-[#262c36]">
              <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Jalur Tersimpan
              </p>
              <div className="space-y-1.5">
                {savedPaths.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActivePath(item.learning_path_data)}
                    className={cn(
                      'w-full rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                      activePath?.goal === item.learning_path_data.goal
                        ? 'border-indigo-400 bg-indigo-50/50 dark:border-indigo-700 dark:bg-indigo-950/30'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-[#262c36] dark:hover:bg-[#1c2128]'
                    )}
                  >
                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                      {item.learning_path_data.goal}
                    </p>
                    <p className="text-[11px] text-slate-500">{item.subject}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="p-5 lg:col-span-8">
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : !activePath ? (
            <EmptyState
              icon={Compass}
              title="Belum ada jalur belajar"
              description="Tentukan mata pelajaran, target akhir, dan kemampuan saat ini agar AI menyusun urutan materi dari tingkat dasar hingga lanjutan."
            />
          ) : (
            <div className="space-y-5">
              <div className="border-b border-slate-200 pb-4 dark:border-[#262c36]">
                <Badge variant="indigo">{activePath.subject}</Badge>
                <h2 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {activePath.goal}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {activePath.overview}
                </p>
              </div>

              <div className="space-y-4">
                {activePath.steps.map((step) => (
                  <div
                    key={step.step_number}
                    className="rounded-xl border border-slate-200 p-4 dark:border-[#262c36]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 font-mono text-xs font-semibold text-white">
                          {step.step_number}
                        </span>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {step.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={levelBadgeVariant(step.level)}>{step.level}</Badge>
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-500">
                          <Clock className="h-3.5 w-3.5" />
                          {step.estimated_minutes} mnt
                        </span>
                      </div>
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {step.description}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {step.key_concepts.map((concept, idx) => (
                        <span
                          key={idx}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 dark:border-[#30363d] dark:bg-[#0d1117] dark:text-slate-300"
                        >
                          {concept}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-[#0d1117]">
                      <span className="text-slate-600 dark:text-slate-400">
                        <strong className="text-slate-800 dark:text-slate-200">Latihan: </strong>
                        {step.practice_task}
                      </span>
                      <div className="flex items-center gap-2">
                        <Link
                          to="/tutor"
                          className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          <MessageSquare className="h-3 w-3" /> Tutor
                        </Link>
                        <Link
                          to="/quiz"
                          className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          <HelpCircle className="h-3 w-3" /> Kuis
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
