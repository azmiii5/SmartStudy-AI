import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../layouts/AuthLayout';
import { useAuth } from '../contexts/AuthContext';
import { Alert, Button, cn, inputClassName } from '../components/ui/Primitives';
import { EDUCATION_LEVELS, GRADES_BY_LEVEL, POPULAR_SUBJECTS } from '../utils/constants';
import type { EducationLevel } from '../types';

export function RegisterPage() {
  const { user, signUp, configured } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [educationLevel, setEducationLevel] = useState<EducationLevel>('SMA');
  const [gradeLevel, setGradeLevel] = useState('Kelas 10');
  const [preferredSubjects, setPreferredSubjects] = useState<string[]>(['Matematika']);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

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
    setError(null);
    setSuccess(null);

    if (fullName.trim().length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Masukkan alamat email yang valid.');
      return;
    }
    if (password.length < 6) {
      setError('Password minimal 6 karakter.');
      return;
    }
    if (preferredSubjects.length === 0) {
      setError('Pilih minimal 1 mata pelajaran yang diminati.');
      return;
    }

    setLoading(true);
    const result = await signUp({
      email: email.trim(),
      password,
      full_name: fullName.trim(),
      education_level: educationLevel,
      grade_level: gradeLevel,
      preferred_subjects: preferredSubjects,
    });
    setLoading(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    if (result.needsEmailVerification) {
      setSuccess(
        'Pendaftaran berhasil! Silakan cek inbox email kamu untuk memverifikasi akun sebelum masuk.'
      );
      return;
    }

    navigate('/dashboard');
  };

  return (
    <AuthLayout
      title="Buat Akun SmartStudy AI"
      subtitle="Sesuaikan jenjang, kelas, dan mata pelajaran untuk pengalaman belajar personal."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && <Alert variant="error" message={error} />}
        {success && <Alert variant="success" message={success} />}

        <div>
          <label
            htmlFor="reg-name"
            className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Nama Lengkap
          </label>
          <input
            id="reg-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Contoh: Nadia Pratama"
            className={inputClassName}
            required
          />
        </div>

        <div>
          <label
            htmlFor="reg-email"
            className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Email
          </label>
          <input
            id="reg-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            className={inputClassName}
            required
          />
        </div>

        <div>
          <label
            htmlFor="reg-password"
            className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Password
          </label>
          <input
            id="reg-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimal 6 karakter"
            className={inputClassName}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="reg-level"
              className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Jenjang Pendidikan
            </label>
            <select
              id="reg-level"
              value={educationLevel}
              onChange={(e) => handleLevelChange(e.target.value as EducationLevel)}
              className={inputClassName}
            >
              {EDUCATION_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="reg-grade"
              className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Kelas / Tingkat
            </label>
            <select
              id="reg-grade"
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
          <span className="mb-2 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Mata Pelajaran yang Diminati ({preferredSubjects.length} dipilih)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {POPULAR_SUBJECTS.map((subject) => {
              const selected = preferredSubjects.includes(subject);
              return (
                <button
                  type="button"
                  key={subject}
                  onClick={() => toggleSubject(subject)}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                    selected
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

        <Button type="submit" loading={loading} disabled={!configured} className="w-full">
          Buat Akun
        </Button>

        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          Sudah memiliki akun?{' '}
          <Link
            to="/login"
            className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
          >
            Masuk di sini
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
