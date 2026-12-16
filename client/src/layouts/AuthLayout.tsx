import React from 'react';
import { GraduationCap, Moon, Sun } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { Alert } from '../components/ui/Primitives';

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { theme, toggleTheme } = useTheme();
  const { configured } = useAuth();

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFB] dark:bg-[#0D1117]">
      <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-[#262c36] dark:bg-[#161b22]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white dark:bg-indigo-500">
            <GraduationCap className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            SmartStudy AI
          </span>
        </div>
        <button
          onClick={toggleTheme}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#30363d] dark:bg-[#0d1117] dark:text-slate-300 dark:hover:bg-[#1c2128]"
          aria-label="Ubah tema"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <div className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {title}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
          </div>

          {!configured && (
            <Alert
              variant="info"
              title="Konfigurasi Supabase Diperlukan"
              message="Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY pada file client/.env sesuai README sebelum masuk atau mendaftar."
            />
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#262c36] dark:bg-[#161b22]">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
