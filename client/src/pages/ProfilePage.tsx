import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Alert, Button, Card, cn, inputClassName } from '../components/ui/Primitives';
import { EDUCATION_LEVELS, GRADES_BY_LEVEL, POPULAR_SUBJECTS } from '../utils/constants';
import type { EducationLevel } from '../types';

export function ProfilePage() {
  const { profile, user, updateProfile } = useAuth();

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [educationLevel, setEducationLevel] = useState<EducationLevel>(
    (profile?.education_level as EducationLevel) || 'SMA'
  );
  const [gradeLevel, setGradeLevel] = useState(profile?.grade_level || 'Kelas 10');
  const [preferredSubjects, setPreferredSubjects] = useState<string[]>(
    profile?.preferred_subjects || []
  );
  const [dailyTargetMinutes, setDailyTargetMinutes] = useState<number>(
    profile?.daily_target_minutes || 45
  );
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      const lvl = (profile.education_level as EducationLevel) || 'SMA';
      setEducationLevel(EDUCATION_LEVELS.includes(lvl) ? lvl : 'SMA');
      setGradeLevel(profile.grade_level || GRADES_BY_LEVEL['SMA'][0]);
      setPreferredSubjects(profile.preferred_subjects || []);
      setDailyTargetMinutes(profile.daily_target_minutes || 45);
    }
  }, [profile]);

  const handleLevelChange = (nextLevel: EducationLevel) => {
    setEducationLevel(nextLevel);
    setGradeLevel(GRADES_BY_LEVEL[nextLevel][0]);
  };

  const toggleSubject = (subject: string) => {
    setPreferredSubjects((prev) =>
      prev.includes(subject) ? prev.filter((item) => item !== subject) : [...prev, subject]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);

    if (fullName.trim().length < 2) {
      setStatus({ type: 'error', message: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (dailyTargetMinutes < 10 || dailyTargetMinutes > 480) {
      setStatus({ type: 'error', message: 'Target belajar harian antara 10 hingga 480 menit.' });
      return;
    }

    setSaving(true);
    const result = await updateProfile({
      full_name: fullName.trim(),
      education_level: educationLevel,
      grade_level: gradeLevel,
      preferred_subjects: preferredSubjects,
      daily_target_minutes: Number(dailyTargetMinutes),
    });
    setSaving(false);

    if (result.error) {
      setStatus({ type: 'error', message: result.error });
    } else {
      setStatus({
        type: 'success',
        message: 'Profil belajar berhasil diperbarui. Konteks AI akan langsung menyesuaikan.',
      });
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Profil & Preferensi Belajar
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Informasi jenjang, kelas, dan mata pelajaran ini digunakan sebagai konteks personalisasi AI Tutor, kuis, dan jalur belajar.
        </p>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          {status && <Alert variant={status.type} message={status.message} />}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Email Akun
            </label>
            <input
              type="email"
              value={user?.email || profile?.email || ''}
              disabled
              className={cn(inputClassName, 'cursor-not-allowed bg-slate-50 opacity-75 dark:bg-[#1c2128]')}
            />
          </div>

          <div>
            <label
              htmlFor="prof-name"
              className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Nama Lengkap
            </label>
            <input
              id="prof-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={inputClassName}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="prof-level"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Jenjang Pendidikan
              </label>
              <select
                id="prof-level"
                value={educationLevel}
                onChange={(e) => handleLevelChange(e.target.value as EducationLevel)}
                className={inputClassName}
              >
                {EDUCATION_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="prof-grade"
                className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Kelas / Tingkat
              </label>
              <select
                id="prof-grade"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                className={inputClassName}
              >
                {GRADES_BY_LEVEL[educationLevel].map((grade) => (
                  <option key={grade} value={grade}>
                    {grade}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="prof-target"
              className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Target Belajar Harian (Menit)
            </label>
            <input
              id="prof-target"
              type="number"
              min={10}
              max={480}
              value={dailyTargetMinutes}
              onChange={(e) => setDailyTargetMinutes(Number(e.target.value))}
              className={inputClassName}
            />
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Mata Pelajaran yang Diminati
            </span>
            <div className="flex flex-wrap gap-1.5">
              {POPULAR_SUBJECTS.map((subject) => {
                const active = preferredSubjects.includes(subject);
                return (
                  <button
                    type="button"
                    key={subject}
                    onClick={() => toggleSubject(subject)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-200'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#30363d] dark:bg-[#0d1117] dark:text-slate-400 dark:hover:bg-[#1c2128]'
                    )}
                  >
                    {subject}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" loading={saving}>
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
