'use client';

import { useState, Suspense } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import AppMessage from '@/components/common/AppMessage';
import { Eye, EyeOff } from 'lucide-react';
import AuthLayout, { authButtonClass, authIconButtonClass, authInputClass, authLabelClass, authLinkClass } from '@/components/auth/AuthLayout';

function Spinner() {
    return (
        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
    );
}

function ResetPasswordForm() {
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    const searchParams = useSearchParams();
    const router = useRouter();
    const { resetPassword } = useAuth();

    const uid = searchParams.get('uid');
    const token = searchParams.get('token');

    const passwordMismatch = confirmPassword.length > 0 && password !== confirmPassword;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (password !== confirmPassword) {
            setError('Konfirmasi password belum sama.');
            return;
        }
        if (password.length < 8) {
            setError('Password harus terdiri dari minimal 8 karakter.');
            return;
        }
        if (!uid || !token) {
            setError('Tautan reset tidak valid. Silakan minta tautan baru.');
            return;
        }

        setIsLoading(true);
        try {
            const res = await resetPassword(uid, token, password);
            if (!res.success) {
                setError(res.error || 'Password gagal diperbarui. Tautan mungkin sudah kedaluwarsa.');
            } else {
                setSuccess(true);
                setTimeout(() => router.push('/login'), 3000);
            }
        } catch {
            setError('Tidak dapat terhubung. Silakan coba lagi.');
        } finally {
            setIsLoading(false);
        }
    };

    if (!uid || !token) {
        return (
            <div className="mt-6 rounded-2xl border border-red-200 dark:border-red-800/40 bg-red-50 dark:bg-red-900/20 p-6 text-center space-y-4">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/40">
                    <svg className="h-7 w-7 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                    </svg>
                </div>
                <p className="font-bold text-red-700 dark:text-red-400">Tautan tidak valid</p>
                <p className="text-sm text-red-600/80 dark:text-red-400/80">Link reset password ini sudah kedaluwarsa atau tidak valid.</p>
                <Link href="/forgot-password" className={`inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-bold bg-[var(--auth-accent)] text-[var(--auth-accent-contrast)] hover:opacity-90 active:scale-[0.98] transition-all`}>
                    Minta Link Baru
                </Link>
            </div>
        );
    }

    if (success) {
        return (
            <div className="mt-6 rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] p-6 text-center space-y-4">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--auth-accent)]/10">
                    <svg className="h-8 w-8 text-[var(--auth-accent)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                </div>
                <div>
                    <p className="font-bold text-[var(--foreground)] text-base">Password berhasil diperbarui!</p>
                    <p className="mt-1.5 text-sm text-[var(--auth-muted)]">Mengalihkan ke halaman login...</p>
                </div>
                <div className="flex justify-center">
                    <svg className="h-5 w-5 animate-spin text-[var(--auth-accent)]" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                </div>
            </div>
        );
    }

    return (
        <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
            {error && <AppMessage variant="warning">{error}</AppMessage>}

            <div className="space-y-5">
                <div>
                    <label htmlFor="password" className={authLabelClass}>Password Baru</label>
                    <div className="relative">
                        <input
                            id="password"
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            className={`${authInputClass} pr-12`}
                            placeholder="Minimal 8 karakter"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                        <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => setShowPassword((v) => !v)}
                            className={authIconButtonClass}
                            aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                            aria-pressed={showPassword}
                        >
                            {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                        </button>
                    </div>
                </div>

                <div>
                    <label htmlFor="confirmPassword" className={authLabelClass}>Konfirmasi Password</label>
                    <div className="relative">
                        <input
                            id="confirmPassword"
                            name="confirmPassword"
                            type={showConfirmPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            className={`${authInputClass} pr-12 ${passwordMismatch ? 'border-red-400 focus:border-red-400 focus:ring-red-400/20' : ''}`}
                            placeholder="Ulangi password baru"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                        />
                        <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => setShowConfirmPassword((v) => !v)}
                            className={authIconButtonClass}
                            aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi' : 'Tampilkan konfirmasi'}
                            aria-pressed={showConfirmPassword}
                        >
                            {showConfirmPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                        </button>
                    </div>
                    {passwordMismatch && (
                        <p className="mt-1.5 text-xs font-semibold text-red-500">Password tidak cocok.</p>
                    )}
                    {!passwordMismatch && confirmPassword && password === confirmPassword && (
                        <p className="mt-1.5 text-xs font-semibold text-emerald-500">✓ Password cocok.</p>
                    )}
                </div>
            </div>

            <button
                type="submit"
                disabled={isLoading || !!passwordMismatch}
                className={authButtonClass}
            >
                {isLoading && <Spinner />}
                {isLoading ? 'Mereset...' : 'Reset Password'}
            </button>
        </form>
    );
}

export default function ResetPasswordPage() {
    return (
        <AuthLayout eyebrow="Keamanan akun" title="Atur password baru" description="Gunakan password minimal 8 karakter untuk melindungi akunmu.">
            <Suspense fallback={<div className="py-10 text-center text-sm font-semibold text-[var(--auth-muted)]">Menyiapkan form...</div>}>
                <ResetPasswordForm />
            </Suspense>
        </AuthLayout>
    );
}
