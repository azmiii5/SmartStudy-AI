import React, { useEffect, useState } from 'react';
import { BookOpen, FileText, FileUp, ListChecks, Trash2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiRequest } from '../services/apiClient';
import type { SummaryRecord } from '../types';
import { POPULAR_SUBJECTS } from '../utils/constants';
import { Alert, Badge, Button, Card, EmptyState, Skeleton, cn, inputClassName } from '../components/ui/Primitives';

export function SmartSummaryPage() {
  const { profile } = useAuth();
  const subjectOptions = Array.from(
    new Set([...(profile?.preferred_subjects || []), ...POPULAR_SUBJECTS])
  );

  const [mode, setMode] = useState<'text' | 'pdf'>('text');
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState(subjectOptions[0] || 'Umum');
  const [contentText, setContentText] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfPreviewInfo, setPdfPreviewInfo] = useState<string | null>(null);

  const [summaries, setSummaries] = useState<SummaryRecord[]>([]);
  const [selected, setSelected] = useState<SummaryRecord | null>(null);
  const [viewMode, setViewMode] = useState<'short' | 'full'>('short');
  const [loadingList, setLoadingList] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSummaries = async () => {
    setLoadingList(true);
    try {
      const res = await apiRequest<{ summaries: SummaryRecord[] }>('/api/summaries');
      setSummaries(res.summaries);
      if (res.summaries.length > 0 && !selected) {
        setSelected(res.summaries[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat rangkuman.');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadSummaries();
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setPdfPreviewInfo(null);
    const file = e.target.files?.[0];
    if (!file) {
      setPdfFile(null);
      return;
    }

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Hanya file bertipe PDF (.pdf) yang diperbolehkan.');
      setPdfFile(null);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Ukuran file PDF maksimal 10 MB.');
      setPdfFile(null);
      return;
    }

    setPdfFile(file);
    try {
      // Inspect page count safely on client using PDF.js
      const pdfjsLib = await import('pdfjs-dist');
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url
      ).toString();
      const buffer = await file.arrayBuffer();
      const doc = await pdfjsLib.getDocument({ data: buffer }).promise;
      setPdfPreviewInfo(`${doc.numPages} halaman · ${(file.size / 1024).toFixed(0)} KB`);
      await doc.destroy();
    } catch {
      setPdfPreviewInfo(`${(file.size / 1024).toFixed(0)} KB`);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'text' && contentText.trim().length < 30) {
      setError('Masukkan teks materi minimal 30 karakter.');
      return;
    }
    if (mode === 'pdf' && !pdfFile) {
      setError('Pilih dokumen PDF terlebih dahulu.');
      return;
    }

    setGenerating(true);
    try {
      let res: { summary: SummaryRecord };
      if (mode === 'pdf' && pdfFile) {
        const formData = new FormData();
        formData.append('file', pdfFile);
        formData.append('subject', subject);
        if (title.trim()) formData.append('title', title.trim());
        res = await apiRequest<{ summary: SummaryRecord }>('/api/ai/summary', {
          method: 'POST',
          body: formData,
          isMultipart: true,
        });
      } else {
        res = await apiRequest<{ summary: SummaryRecord }>('/api/ai/summary', {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim() || undefined,
            subject,
            content_text: contentText.trim(),
          }),
        });
      }

      setSummaries((prev) => [res.summary, ...prev]);
      setSelected(res.summary);
      setTitle('');
      setContentText('');
      setPdfFile(null);
      setPdfPreviewInfo(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat rangkuman.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/summaries/${id}`, { method: 'DELETE' });
      const next = summaries.filter((s) => s.id !== id);
      setSummaries(next);
      if (selected?.id === id) {
        setSelected(next[0] ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus rangkuman.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form Generator */}
        <Card className="p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Buat Rangkuman Materi
            </h1>
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-[#30363d]">
              <button
                type="button"
                onClick={() => setMode('text')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  mode === 'text'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400'
                )}
              >
                Teks
              </button>
              <button
                type="button"
                onClick={() => setMode('pdf')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  mode === 'pdf'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400'
                )}
              >
                PDF
              </button>
            </div>
          </div>

          <form onSubmit={handleGenerate} className="space-y-4">
            {error && <Alert variant="error" message={error} />}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                  Judul Materi (Opsional)
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Otomatis dari isi"
                  className={inputClassName}
                />
              </div>
            </div>

            {mode === 'text' ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Tempel Teks Pelajaran
                </label>
                <textarea
                  rows={8}
                  value={contentText}
                  onChange={(e) => setContentText(e.target.value)}
                  placeholder="Tempel catatan kelas, artikel, atau isi buku pelajaran di sini (minimal 30 karakter)..."
                  maxLength={15000}
                  className={inputClassName}
                />
                <p className="mt-1 text-right font-mono text-[11px] text-slate-400">
                  {contentText.length} / 15000
                </p>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Unggah Dokumen PDF (Maks. 10 MB)
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center transition-colors hover:border-indigo-400 dark:border-[#30363d] dark:bg-[#0d1117] dark:hover:border-indigo-500">
                  <FileUp className="mb-2 h-6 w-6 text-indigo-500" />
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {pdfFile ? pdfFile.name : 'Klik untuk memilih file PDF'}
                  </span>
                  <span className="mt-1 text-[11px] text-slate-500">
                    {pdfPreviewInfo || 'Hanya dokumen PDF berisi teks yang didukung'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            <Button type="submit" loading={generating} className="w-full">
              {generating ? 'Merangkum Materi...' : 'Buat Smart Summary'}
            </Button>
          </form>
        </Card>

        {/* Summary Output Viewer */}
        <Card className="p-5 lg:col-span-7">
          {!selected ? (
            <EmptyState
              icon={FileText}
              title="Belum ada rangkuman dipilih"
              description="Tempel teks materi atau unggah file PDF di panel sebelah kiri untuk menghasilkan rangkuman pendek, lengkap, poin penting, istilah kunci, dan kesimpulan."
            />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-[#262c36]">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="indigo">{selected.subject || 'Umum'}</Badge>
                    {selected.source_filename && (
                      <Badge variant="neutral">{selected.source_filename}</Badge>
                    )}
                  </div>
                  <h2 className="mt-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {selected.title}
                  </h2>
                </div>

                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-[#30363d]">
                  <button
                    type="button"
                    onClick={() => setViewMode('short')}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium',
                      viewMode === 'short'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-400'
                    )}
                  >
                    Ringkasan Pendek
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('full')}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium',
                      viewMode === 'full'
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-400'
                    )}
                  >
                    Ringkasan Lengkap
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-800 dark:border-[#262c36] dark:bg-[#0d1117] dark:text-slate-200">
                <p className="whitespace-pre-line">
                  {viewMode === 'short' ? selected.short_summary : selected.full_summary}
                </p>
              </div>

              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <ListChecks className="h-3.5 w-3.5 text-indigo-500" />
                  Poin-Poin Penting
                </h3>
                <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                  {selected.key_points.map((point, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <BookOpen className="h-3.5 w-3.5 text-indigo-500" />
                  Istilah Penting & Definisi
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {selected.key_terms.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 p-3 dark:border-[#262c36]"
                    >
                      <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                        {item.term}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {item.definition}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-indigo-200/80 bg-indigo-50/50 p-3.5 dark:border-indigo-900/70 dark:bg-indigo-950/30">
                <p className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                  Kesimpulan
                </p>
                <p className="mt-1 text-xs leading-relaxed text-indigo-950/90 dark:text-indigo-100/90">
                  {selected.conclusion}
                </p>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Saved Summaries History */}
      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
          Arsip Rangkuman Tersimpan
        </h2>
        {loadingList ? (
          <Skeleton className="h-24 w-full" />
        ) : summaries.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Belum ada rangkuman yang tersimpan.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {summaries.map((item) => (
              <div
                key={item.id}
                className={cn(
                  'flex items-start justify-between rounded-lg border p-3 transition-colors',
                  selected?.id === item.id
                    ? 'border-indigo-400 bg-indigo-50/40 dark:border-indigo-700 dark:bg-indigo-950/30'
                    : 'border-slate-200 hover:bg-slate-50 dark:border-[#262c36] dark:hover:bg-[#1c2128]'
                )}
              >
                <button
                  type="button"
                  onClick={() => setSelected(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {item.subject || 'Umum'} ·{' '}
                    {new Date(item.created_at).toLocaleDateString('id-ID')}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="ml-2 rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                  title="Hapus rangkuman"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
