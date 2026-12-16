import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  HelpCircle,
  History,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../services/apiClient';
import type {
  QuizAttempt,
  QuizDifficulty,
  QuizQuestionType,
  QuizRecord,
} from '../types';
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

interface AiWrongAnalysis {
  misconception_analysis: string;
  step_by_step_explanation: string;
  concept_reminder: string;
  practice_tip: string;
}

export function QuizGeneratorPage() {
  const { profile } = useAuth();
  const subjectOptions = Array.from(
    new Set([...(profile?.preferred_subjects || []), ...POPULAR_SUBJECTS])
  );

  const [subject, setSubject] = useState(subjectOptions[0] || 'Matematika');
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('sedang');
  const [questionCount, setQuestionCount] = useState(5);
  const [questionType, setQuestionType] = useState<QuizQuestionType>('multiple_choice');

  const [activeQuiz, setActiveQuiz] = useState<QuizRecord | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [startedAt, setStartedAt] = useState<number>(Date.now());
  const [attemptResult, setAttemptResult] = useState<QuizAttempt | null>(null);

  const [attemptsHistory, setAttemptsHistory] = useState<QuizAttempt[]>([]);
  const [savedQuizzes, setSavedQuizzes] = useState<QuizRecord[]>([]);
  const [aiExplanations, setAiExplanations] = useState<Record<string, AiWrongAnalysis>>({});
  const [explainingId, setExplainingId] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingLists, setLoadingLists] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadQuizData = async () => {
    setLoadingLists(true);
    try {
      const [qRes, hRes] = await Promise.all([
        apiRequest<{ quizzes: QuizRecord[] }>('/api/quizzes'),
        apiRequest<{ attempts: QuizAttempt[] }>('/api/quizzes/attempts/history'),
      ]);
      setSavedQuizzes(qRes.quizzes);
      setAttemptsHistory(hRes.attempts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat kuis.');
    } finally {
      setLoadingLists(false);
    }
  };

  useEffect(() => {
    loadQuizData();
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (topic.trim().length < 2) {
      setError('Masukkan topik materi minimal 2 karakter.');
      return;
    }

    setGenerating(true);
    setAttemptResult(null);
    setAiExplanations({});
    try {
      const res = await apiRequest<{ quiz: QuizRecord }>('/api/ai/quiz', {
        method: 'POST',
        body: JSON.stringify({
          subject,
          topic: topic.trim(),
          difficulty,
          question_count: Number(questionCount),
          question_type: questionType,
        }),
      });
      setActiveQuiz(res.quiz);
      setAnswers({});
      setStartedAt(Date.now());
      setSavedQuizzes((prev) => [res.quiz, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat soal kuis.');
    } finally {
      setGenerating(false);
    }
  };

  const openSavedQuiz = async (quizId: string) => {
    setError(null);
    setAttemptResult(null);
    setAiExplanations({});
    try {
      const res = await apiRequest<{ quiz: QuizRecord }>(`/api/quizzes/${quizId}`);
      setActiveQuiz(res.quiz);
      setAnswers({});
      setStartedAt(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuka kuis.');
    }
  };

  const handleDeleteQuiz = async (quizId: string) => {
    try {
      await apiRequest(`/api/quizzes/${quizId}`, { method: 'DELETE' });
      setSavedQuizzes((prev) => prev.filter((q) => q.id !== quizId));
      if (activeQuiz?.id === quizId) {
        setActiveQuiz(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus kuis.');
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz) return;
    setError(null);
    setSubmitting(true);
    try {
      const durationSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      const res = await apiRequest<{ attempt: QuizAttempt }>(
        `/api/quizzes/${activeQuiz.id}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({
            answers,
            duration_seconds: durationSeconds,
          }),
        }
      );
      setAttemptResult(res.attempt);
      setAttemptsHistory((prev) => [res.attempt, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menilai kuis.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExplainWrong = async (item: QuizAttempt['detailed_results'][number]) => {
    setExplainingId(item.question_id);
    setError(null);
    try {
      const res = await apiRequest<{ explanation: AiWrongAnalysis }>('/api/ai/explain', {
        method: 'POST',
        body: JSON.stringify({
          subject: attemptResult?.subject || subject,
          topic: item.topic_tag || attemptResult?.topic || topic,
          question_text: item.question_text,
          user_answer: item.user_answer,
          correct_answer: item.correct_answer,
          existing_explanation: item.explanation,
        }),
      });
      setAiExplanations((prev) => ({
        ...prev,
        [item.question_id]: res.explanation,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menganalisis jawaban dengan AI.');
    } finally {
      setExplainingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Setup Kuis */}
        <Card className="p-5 lg:col-span-4">
          <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Generator Kuis AI
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Soal dibuat otomatis sesuai jenjang dan topik pilihanmu.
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
                Topik Spesifik
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Contoh: Persamaan Kuadrat, Hukum Newton"
                className={inputClassName}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Tingkat Kesulitan
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as QuizDifficulty)}
                  className={inputClassName}
                >
                  <option value="mudah">Mudah</option>
                  <option value="sedang">Sedang</option>
                  <option value="sulit">Sulit</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Jumlah Soal
                </label>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value))}
                  className={inputClassName}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Jenis Soal
              </label>
              <select
                value={questionType}
                onChange={(e) => setQuestionType(e.target.value as QuizQuestionType)}
                className={inputClassName}
              >
                <option value="multiple_choice">Pilihan Ganda</option>
                <option value="true_false">Benar atau Salah</option>
                <option value="short_answer">Isian Singkat</option>
                <option value="mixed">Campuran</option>
              </select>
            </div>

            <Button type="submit" loading={generating} className="w-full">
              {generating ? 'Menyusun Soal...' : 'Buat Kuis Baru'}
            </Button>
          </form>
        </Card>

        {/* Active Quiz / Graded Attempt */}
        <Card className="p-5 lg:col-span-8">
          {attemptResult ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-[#262c36]">
                <div>
                  <Badge variant={attemptResult.score >= 75 ? 'success' : 'warning'}>
                    Hasil Evaluasi
                  </Badge>
                  <h2 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {attemptResult.quiz_title || activeQuiz?.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Benar {attemptResult.correct_count} dari {attemptResult.total_questions} soal ·{' '}
                    Durasi {attemptResult.duration_seconds} detik
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-wider text-slate-500">Skor Akhir</p>
                    <p className="font-mono text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                      {attemptResult.score}%
                    </p>
                  </div>
                  {activeQuiz && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openSavedQuiz(activeQuiz.id)}
                    >
                      Ulangi Kuis
                    </Button>
                  )}
                </div>
              </div>

              {attemptResult.weak_topics.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
                  <span className="font-semibold">Analisis Topik yang Perlu Diperkuat: </span>
                  {attemptResult.weak_topics.join(', ')}
                </div>
              )}

              <div className="space-y-3">
                {attemptResult.detailed_results.map((item, idx) => {
                  const aiDetail = aiExplanations[item.question_id];
                  return (
                    <div
                      key={item.question_id}
                      className="rounded-xl border border-slate-200 p-4 dark:border-[#262c36]"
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

                      <div className="mt-2.5 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                        <div className="rounded-md bg-slate-50 p-2.5 dark:bg-[#0d1117]">
                          <span className="text-slate-500">Jawabanmu: </span>
                          <span
                            className={
                              item.is_correct
                                ? 'font-semibold text-emerald-700 dark:text-emerald-300'
                                : 'font-semibold text-red-600 dark:text-red-400'
                            }
                          >
                            {item.user_answer || '(Kosong)'}
                          </span>
                        </div>
                        <div className="rounded-md bg-emerald-50/60 p-2.5 dark:bg-emerald-950/20">
                          <span className="text-slate-500">Kunci Jawaban: </span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                            {item.correct_answer}
                          </span>
                        </div>
                      </div>

                      <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          Pembahasan:{' '}
                        </span>
                        {item.explanation}
                      </p>

                      {!item.is_correct && !aiDetail && (
                        <div className="mt-3">
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={explainingId === item.question_id}
                            onClick={() => handleExplainWrong(item)}
                          >
                            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                            Analisis Kesalahan dengan AI
                          </Button>
                        </div>
                      )}

                      {aiDetail && (
                        <div className="mt-3 space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 text-xs dark:border-indigo-900/70 dark:bg-indigo-950/30">
                          <p>
                            <span className="font-semibold">Letak Kekeliruan: </span>
                            {aiDetail.misconception_analysis}
                          </p>
                          <p>
                            <span className="font-semibold">Langkah Benar: </span>
                            {aiDetail.step_by_step_explanation}
                          </p>
                          <p>
                            <span className="font-semibold">Ingat Konsep: </span>
                            {aiDetail.concept_reminder}
                          </p>
                          <p>
                            <span className="font-semibold">Tips Latihan: </span>
                            {aiDetail.practice_tip}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : activeQuiz?.questions ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-[#262c36]">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="indigo">{activeQuiz.subject}</Badge>
                    <Badge variant="neutral">{activeQuiz.difficulty}</Badge>
                  </div>
                  <h2 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {activeQuiz.title}
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  {Object.keys(answers).length} / {activeQuiz.questions.length} terjawab
                </span>
              </div>

              <div className="space-y-4">
                {activeQuiz.questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-slate-200 p-4 dark:border-[#262c36]"
                  >
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {idx + 1}. {q.question_text}
                    </p>

                    {q.question_type === 'short_answer' ? (
                      <input
                        type="text"
                        value={answers[q.id] || ''}
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Ketik jawaban singkatmu di sini..."
                        className={cn(inputClassName, 'mt-3')}
                      />
                    ) : (
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {q.options.map((opt) => {
                          const selected = answers[q.id] === opt;
                          return (
                            <button
                              type="button"
                              key={opt}
                              onClick={() =>
                                setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                              }
                              className={cn(
                                'rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors',
                                selected
                                  ? 'border-indigo-500 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-100'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#30363d] dark:bg-[#0d1117] dark:text-slate-300 dark:hover:bg-[#1c2128]'
                              )}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <Button onClick={handleSubmitQuiz} loading={submitting} size="lg">
                  Kumpulkan & Nilai Otomatis
                </Button>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={HelpCircle}
              title="Siap Menguji Pemahamanmu?"
              description="Tentukan mata pelajaran, topik, kesulitan, dan jumlah soal di panel sebelah kiri, atau pilih salah satu kuis tersimpan di bawah."
            />
          )}
        </Card>
      </div>

      {/* Saved Quizzes & Attempt History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Bank Kuis Tersimpan
          </h2>
          {loadingLists ? (
            <Skeleton className="h-24 w-full" />
          ) : savedQuizzes.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Belum ada kuis yang dibuat.
            </p>
          ) : (
            <div className="space-y-2">
              {savedQuizzes.map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 dark:border-[#262c36]"
                >
                  <button
                    type="button"
                    onClick={() => openSavedQuiz(q.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {q.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {q.subject} · {q.question_count} soal · {q.difficulty}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteQuiz(q.id)}
                    className="ml-2 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                    title="Hapus kuis"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <History className="h-4 w-4 text-indigo-500" />
            Riwayat Hasil Kuis
          </h2>
          {loadingLists ? (
            <Skeleton className="h-24 w-full" />
          ) : attemptsHistory.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Belum ada kuis yang dikerjakan.
            </p>
          ) : (
            <div className="space-y-2">
              {attemptsHistory.map((attempt) => (
                <button
                  key={attempt.id}
                  type="button"
                  onClick={() => setAttemptResult(attempt)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-left transition-colors hover:bg-slate-50 dark:border-[#262c36] dark:hover:bg-[#1c2128]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {attempt.quiz_title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {attempt.subject} · {attempt.correct_count}/{attempt.total_questions} benar ·{' '}
                      {new Date(attempt.completed_at).toLocaleDateString('id-ID')}
                    </p>
                  </div>
                  <Badge variant={attempt.score >= 75 ? 'success' : 'warning'}>
                    {attempt.score}%
                  </Badge>
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
