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

function PasswordStrengthBar({ password }) {
    const getStrength = (pw) => {
        if (!pw) return 0;
        let score = 0;
        if (pw.length >= 8) score++;
        if (pw.length >= 12) score++;
        if (/[A-Z]/.test(pw)) score++;
        if (/[0-9]/.test(pw)) score++;
        if (/[^A-Za-z0-9]/.test(pw)) score++;
        return score;
    };

    const strength = getStrength(password);
    const labels = ['', 'Sangat Lemah', 'Lemah', 'Sedang', 'Kuat', 'Sangat Kuat'];
    const colors = ['', 'bg-red-500', 'bg-orange-400', 'bg-yellow-400', 'bg-blue-500', 'bg-emerald-500'];
    const textColors = ['', 'text-red-500', 'text-orange-400', 'text-yellow-500', 'text-blue-500', 'text-emerald-500'];

    if (!password) return null;

    return (
        <div className="mt-2 space-y-1.5">
            <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((i) => (
                    <div
                        key={i}
                        className={`h-1 flex-1 rounded-full transition-all duration-300 ${i <= strength ? colors[strength] : 'bg-gray-200 dark:bg-gray-700'}`}
                    />
                ))}
            </div>
            {strength > 0 && (
                <p className={`text-xs font-semibold ${textColors[strength]}`}>{labels[strength]}</p>
            )}
        </div>
    );
}

export default function RegisterPage() {
    const [username, setUsername] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { register } = useAuth();

    const passwordMismatch = confirmPassword.length > 0 && password !== confirmPassword;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (password !== confirmPassword) {
            setError('Konfirmasi password belum sama.');
            return;
        }
        setError('');
        setIsLoading(true);
        try {
            const res = await register(username, email, password);
            if (!res.success) setError(res.error);
        } catch {
            setError('Tidak dapat terhubung. Silakan coba lagi.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <AuthLayout eyebrow="Mulai perjalananmu" title="Buat akun JBook" description="Simpan progres dan susun rutinitas belajar bahasa Jepangmu sendiri.">
            <form className="space-y-5" onSubmit={handleSubmit}>
                {error && (
                    <AppMessage variant="warning" className="text-sm">{error}</AppMessage>
                )}

                <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 sm:gap-y-5">
                    <div>
                        <label htmlFor="username" className={authLabelClass}>Username</label>
                        <input
                            id="username"
                            name="username"
                            type="text"
                            autoComplete="username"
                            required
                            className={authInputClass}
                            placeholder="Username unikmu"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                        />
                    </div>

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
                                {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                            </button>
                        </div>
                        <PasswordStrengthBar password={password} />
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
                                placeholder="Ulangi password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                            />
                            <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => setShowConfirmPassword((v) => !v)}
                                className={authIconButtonClass}
                                aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                                aria-pressed={showConfirmPassword}
                            >
                                {showConfirmPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                            </button>
                        </div>
                        {passwordMismatch && (
                            <p className="mt-1.5 text-xs font-semibold text-red-500">Password tidak cocok.</p>
                        )}
                    </div>
                </div>

                <button type="submit" disabled={isLoading || passwordMismatch} className={authButtonClass}>
                    {isLoading && <Spinner />}
                    {isLoading ? 'Membuat akun...' : 'Daftar Sekarang'}
                </button>
            </form>

            <div className="mt-8 text-center">
                <p className="text-sm text-[var(--auth-muted)]">
                    Sudah punya akun?{' '}
                    <Link href="/login" className={authLinkClass}>Masuk</Link>
                </p>
            </div>
        </AuthLayout>
    );
}
