'use client';

import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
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

export default function LoginPage() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { login } = useAuth();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setIsLoading(true);
        try {
            const res = await login(email, password);
            if (!res.success) setError(res.error);
        } catch {
            setError('Tidak dapat terhubung. Silakan coba lagi.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthLayout eyebrow="ようこそ" title="Masuk ke JBook" description="Lanjutkan belajar bahasa Jepang dari tempat terakhir kamu berhenti.">
            <form className="space-y-5" onSubmit={handleSubmit}>
                {error && (
                    <AppMessage variant="warning" className="text-sm">
                        {error}
                    </AppMessage>
                )}

                <div className="space-y-5">
                    <div>
                        <label htmlFor="email-address" className={authLabelClass}>Email</label>
                        <input
                            id="email-address"
                            name="email"
                            type="email"
                            autoComplete="email"
                            required
                            className={authInputClass}
                            placeholder="nama@email.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                    </div>
                    <div>
                        <label htmlFor="password" className={authLabelClass}>Password</label>
                        <div className="relative">
                            <input
                                id="password"
                                name="password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="current-password"
                                required
                                className={`${authInputClass} pr-12`}
                                placeholder="••••••••"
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
                                {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                            </button>
                        </div>
                    </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input type="checkbox" className="h-4 w-4 rounded accent-[var(--auth-accent)] cursor-pointer" />
                        <span className="text-sm text-[var(--auth-muted)]">Ingat saya</span>
                    </label>
                    <Link href="/forgot-password" className={`text-sm ${authLinkClass}`}>
                        Lupa Password?
                    </Link>
                </div>

                <button type="submit" disabled={isLoading} className={authButtonClass}>
                    {isLoading && <Spinner />}
                    {isLoading ? 'Memeriksa akun...' : 'Masuk Sekarang'}
                </button>
            </form>

            <div className="mt-8 text-center">
                <p className="text-sm text-[var(--auth-muted)]">
                    Belum punya akun?{' '}
                    <Link href="/register" className={authLinkClass}>Daftar gratis</Link>
                </p>
            </div>
        </AuthLayout>
    );
}
