import React, { useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, Circle, Clock, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../services/apiClient';
import type { StudyPlan } from '../types';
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

export function StudyPlannerPage() {
  const { profile } = useAuth();
  const subjectOptions = Array.from(
    new Set([...(profile?.preferred_subjects || []), ...POPULAR_SUBJECTS])
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const [plans, setPlans] = useState<StudyPlan[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState(subjectOptions[0] || 'Matematika');
  const [topic, setTopic] = useState('');
  const [scheduledDate, setScheduledDate] = useState(todayIso);
  const [startTime, setStartTime] = useState('19:00');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPlans = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ plans: StudyPlan[] }>('/api/study/plans');
      setPlans(res.plans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat jadwal belajar.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlans();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 2) {
      setError('Judul tugas belajar wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiRequest<{ plan: StudyPlan }>('/api/study/plans', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          subject,
          topic: topic.trim() || null,
          scheduled_date: scheduledDate,
          start_time: startTime || null,
          duration_minutes: Number(durationMinutes),
          daily_target_minutes: profile?.daily_target_minutes || 45,
          priority,
          notes: notes.trim() || null,
        }),
      });
      setPlans((prev) =>
        [...prev, res.plan].sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date))
      );
      setTitle('');
      setTopic('');
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan jadwal belajar.');
    } finally {
      setSaving(false);
    }
  };

  const toggleCompleted = async (plan: StudyPlan) => {
    const nextStatus = plan.status === 'completed' ? 'pending' : 'completed';
    try {
      const res = await apiRequest<{ plan: StudyPlan }>(`/api/study/plans/${plan.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      setPlans((prev) => prev.map((p) => (p.id === plan.id ? res.plan : p)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status jadwal.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/study/plans/${id}`, { method: 'DELETE' });
      setPlans((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus jadwal.');
    }
  };

  const groupedByDate = plans.reduce<Record<string, StudyPlan[]>>((acc, item) => {
    const list = acc[item.scheduled_date] ?? [];
    list.push(item);
    acc[item.scheduled_date] = list;
    return acc;
  }, {});

  const todayMinutesPlanned = plans
    .filter((p) => p.scheduled_date === todayIso)
    .reduce((sum, p) => sum + p.duration_minutes, 0);
  const todayMinutesCompleted = plans
    .filter((p) => p.scheduled_date === todayIso && p.status === 'completed')
    .reduce((sum, p) => sum + p.duration_minutes, 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form Tambah Jadwal */}
        <Card className="p-5 lg:col-span-4">
          <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Tambah Jadwal Belajar
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Atur target harian, mata pelajaran, dan waktu belajarmu.
          </p>

          <form onSubmit={handleCreate} className="mt-4 space-y-3">
            {error && <Alert variant="error" message={error} />}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Judul Kegiatan
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Latihan Soal Trigonometri"
                className={inputClassName}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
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
                  Prioritas
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
                  className={inputClassName}
                >
                  <option value="low">Rendah</option>
                  <option value="medium">Sedang</option>
                  <option value="high">Tinggi</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Tanggal
                </label>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className={inputClassName}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Jam Mulai
                </label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className={inputClassName}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Durasi (Menit)
                </label>
                <input
                  type="number"
                  min={5}
                  max={600}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className={inputClassName}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Topik (Opsional)
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Subtopik"
                  className={inputClassName}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Catatan (Opsional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Fokus atau target halaman..."
                className={inputClassName}
              />
            </div>

            <Button type="submit" loading={saving} className="w-full">
              <Plus className="h-4 w-4" />
              Simpan Jadwal
            </Button>
          </form>
        </Card>

        {/* Daftar & Kalender Jadwal */}
        <Card className="p-5 lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-[#262c36]">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Agenda & Kalender Belajar
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hari ini: {todayMinutesCompleted} / {todayMinutesPlanned} menit direncanakan selesai
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-[#30363d]">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium',
                  viewMode === 'list'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400'
                )}
              >
                Daftar Tugas
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium',
                  viewMode === 'calendar'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400'
                )}
              >
                Kalender per Tanggal
              </button>
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : plans.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="Belum ada jadwal belajar"
              description="Tambahkan rencana belajar harianmu di panel sebelah kiri agar target belajarmu teratur dan terpantau."
            />
          ) : viewMode === 'list' ? (
            <div className="space-y-2.5">
              {plans.map((plan) => {
                const done = plan.status === 'completed';
                return (
                  <div
                    key={plan.id}
                    className={cn(
                      'flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors',
                      done
                        ? 'border-emerald-200/80 bg-emerald-50/30 dark:border-emerald-900/50 dark:bg-emerald-950/10'
                        : 'border-slate-200 dark:border-[#262c36]'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleCompleted(plan)}
                      className="mt-0.5 shrink-0 text-slate-400 hover:text-indigo-600"
                      title={done ? 'Tandai belum selesai' : 'Tandai selesai'}
                    >
                      {done ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                      ) : (
                        <Circle className="h-5 w-5" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            'text-sm font-semibold',
                            done
                              ? 'text-slate-500 line-through dark:text-slate-400'
                              : 'text-slate-900 dark:text-slate-100'
                          )}
                        >
                          {plan.title}
                        </span>
                        <Badge variant="indigo">{plan.subject}</Badge>
                        {plan.priority === 'high' && <Badge variant="danger">Prioritas Tinggi</Badge>}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                        <span>{plan.scheduled_date}</span>
                        {plan.start_time && <span>{plan.start_time.slice(0, 5)}</span>}
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock className="h-3 w-3" /> {plan.duration_minutes} mnt
                        </span>
                      </div>
                      {plan.notes && (
                        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                          {plan.notes}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDelete(plan.id)}
                      className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                      title="Hapus jadwal"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {Object.entries(groupedByDate).map(([dateStr, items]) => (
                <div
                  key={dateStr}
                  className="rounded-xl border border-slate-200 p-4 dark:border-[#262c36]"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-[#262c36]">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {new Date(`${dateStr}T00:00:00`).toLocaleDateString('id-ID', {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'short',
                      })}
                    </span>
                    <Badge variant="neutral">{items.length} sesi</Badge>
                  </div>
                  <div className="space-y-2">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs dark:bg-[#0d1117]"
                      >
                        <button
                          type="button"
                          onClick={() => toggleCompleted(item)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          {item.status === 'completed' ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                          ) : (
                            <Circle className="h-4 w-4 shrink-0 text-slate-400" />
                          )}
                          <span
                            className={cn(
                              'truncate font-medium',
                              item.status === 'completed' && 'line-through opacity-60'
                            )}
                          >
                            {item.start_time ? `${item.start_time.slice(0, 5)} · ` : ''}
                            {item.title}
                          </span>
                        </button>
                        <span className="font-mono text-[11px] text-slate-500">
                          {item.duration_minutes}m
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
