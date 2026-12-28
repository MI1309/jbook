'use client';

import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import Link from 'next/link';
import AppMessage from '@/components/common/AppMessage';
import AuthLayout, { authButtonClass, authInputClass, authLabelClass, authLinkClass } from '@/components/auth/AuthLayout';

function Spinner() {
    return (
        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
    );
}

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [sentTo, setSentTo] = useState('');
    const [debugResetLink, setDebugResetLink] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { forgotPassword } = useAuth();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSentTo('');
        setIsLoading(true);

        try {
            const res = await forgotPassword(email);
            if (!res.success) {
                setError(res.error || 'Terjadi kesalahan. Silakan coba lagi.');
            } else if (!res.email_sent) {
                setError(res.message || 'Email reset belum berhasil dikirim. Silakan hubungi admin.');
            } else {
                setSentTo(email);
                if (res.reset_link) setDebugResetLink(res.reset_link);
            }
        } catch {
            setError('Tidak dapat terhubung. Silakan coba lagi.');
        } finally {
            setIsLoading(false);
        }
    };

    // Tampilan sukses: form disembunyikan, card sukses besar ditampilkan
    if (sentTo) {
        return (
            <AuthLayout eyebrow="Pemulihan akun" title="Cek emailmu" description="Tautan untuk membuat password baru sudah dikirim.">
                <div className="mt-6 rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] p-6 text-center space-y-4">
                    {/* Ikon sukses */}
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--auth-accent)]/10">
                        <svg className="h-8 w-8 text-[var(--auth-accent)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                        </svg>
                    </div>
                    <div>
                        <p className="font-bold text-[var(--foreground)] text-base">Email terkirim!</p>
                        <p className="mt-1 text-sm text-[var(--auth-muted)]">
                            Kami mengirim tautan reset ke:
                        </p>
                        <p className="mt-1 text-sm font-bold text-[var(--auth-accent)] break-all">{sentTo}</p>
                    </div>
                    <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700/40 px-4 py-3 text-left">
                        <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                            💡 Tidak ada di inbox? Periksa folder <strong>Spam</strong> atau <strong>Promosi</strong> kamu.
                        </p>
                    </div>
                    {debugResetLink && (
                        <div className="rounded-xl border border-[var(--border-color)] bg-black/5 dark:bg-black/20 p-3 text-left">
                            <p className="mb-1 text-[10px] font-black uppercase tracking-widest opacity-60">Debug Link:</p>
                            <a href={debugResetLink} className="break-all text-[10px] font-bold text-[var(--auth-accent)] underline" target="_blank" rel="noopener noreferrer">{debugResetLink}</a>
                        </div>
                    )}
                </div>
                <div className="mt-6 text-center">
                    <button
                        type="button"
                        onClick={() => { setSentTo(''); setEmail(''); }}
                        className="text-sm text-[var(--auth-muted)] hover:text-[var(--auth-accent)] transition-colors font-semibold"
                    >
                        ← Kirim ke email lain
                    </button>
                </div>
            </AuthLayout>
        );
    }

    return (
        <AuthLayout eyebrow="Pemulihan akun" title="Lupa password?" description="Masukkan email akunmu. Kami akan mengirimkan tautan untuk membuat password baru.">
            <form className="space-y-6" onSubmit={handleSubmit}>
                {error && (
                    <AppMessage variant="warning" className="text-sm">{error}</AppMessage>
                )}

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

                <button type="submit" disabled={isLoading} className={authButtonClass}>
                    {isLoading && <Spinner />}
                    {isLoading ? 'Mengirim...' : 'Kirim Link Reset'}
                </button>
            </form>

            <div className="mt-6 text-center">
                <Link href="/login" className={`text-sm ${authLinkClass}`}>← Kembali ke login</Link>
            </div>
        </AuthLayout>
    );
}
