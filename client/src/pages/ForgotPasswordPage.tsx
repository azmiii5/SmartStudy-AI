import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '../layouts/AuthLayout';
import { useAuth } from '../contexts/AuthContext';
import { Alert, Button, inputClassName } from '../components/ui/Primitives';

export function ForgotPasswordPage() {
  const { sendPasswordReset, configured } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSent(false);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Masukkan alamat email yang valid.');
      return;
    }

    setLoading(true);
    const result = await sendPasswordReset(email.trim());
    setLoading(false);

    if (result.error) {
      setError(result.error);
      return;
    }
    setSent(true);
  };

  return (
    <AuthLayout
      title="Reset Password"
      subtitle="Masukkan email akunmu untuk menerima tautan pemulihan password."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && <Alert variant="error" message={error} />}
        {sent && (
          <Alert
            variant="success"
            message="Tautan reset password telah dikirim ke email kamu jika akun terdaftar."
          />
        )}

        <div>
          <label
            htmlFor="reset-email"
            className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Email Terdaftar
          </label>
          <input
            id="reset-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            className={inputClassName}
            required
          />
        </div>

        <Button type="submit" loading={loading} disabled={!configured} className="w-full">
          Kirim Tautan Reset
        </Button>

        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          Kembali ke{' '}
          <Link
            to="/login"
            className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
          >
            Halaman Masuk
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
