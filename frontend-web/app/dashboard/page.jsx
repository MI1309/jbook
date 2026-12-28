'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { getUserAnalytics } from '@/lib/api';
import { getGuestAnalytics } from '@/lib/local-analytics';
import Link from 'next/link';
import AppMessage from '@/components/common/AppMessage';
import Dashboard from './Dashboard';

export default function DashboardOverviewPage() {
    const { user, loading } = useAuth();
    const { theme, mounted } = useTheme();
    const [analytics, setAnalytics] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (loading) return;

        let isCurrent = true;
        async function fetchAnalytics() {
            setIsLoading(true);
            setError(null);
            try {
                const data = user ? await getUserAnalytics() : getGuestAnalytics();
                if (isCurrent) setAnalytics(data);
            } catch (err) {
                console.error("Error fetching analytics:", err);
                if (isCurrent) setError("Gagal memuat data latihan. Coba lagi nanti.");
            } finally {
                if (isCurrent) setIsLoading(false);
            }
        }

        fetchAnalytics();
        return () => { isCurrent = false; };
    }, [user, loading]);

    if (loading || (isLoading && !analytics)) {
    return (
        <div className={`flex items-center justify-center min-h-[40vh] ${!mounted ? 'bg-[var(--surface-raised)]' : (theme === 'dark' ? 'bg-[var(--surface)]' : 'bg-[var(--surface-raised)]')}`}>
            <svg className="animate-spin h-12 w-12 text-[var(--accent)]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
        </div>
    );
}

    // continue after loading check

    const totalExercises = analytics?.total_attempts || 0;
    const accuracy = analytics?.accuracy || 0.0;
    const levelStats = analytics?.level_stats || [];
    const weakestLevel = levelStats.length > 0 && totalExercises > 10
        ? [...levelStats].filter(l => l.total > 2).sort((a, b) => a.accuracy - b.accuracy)[0]
        : null;

    const rawMistakes = analytics?.wrong_stats || [];
    const groupedMap = new Map();
    rawMistakes.forEach(m => {
        const type = m.type === 'bunpo' ? 'grammar' : (m.type === 'kotoba' ? 'vocab' : m.type);
        const key = `${type}|${m.character}`;
        if (groupedMap.has(key)) {
            const existing = groupedMap.get(key);
            existing.count += (m.count || 1);
        } else {
            groupedMap.set(key, { ...m, type, count: m.count || 1 });
        }
    });
    const topMistakes = Array.from(groupedMap.values()).sort((a, b) => b.count - a.count);

    const tc = (dark, light) => !mounted ? light : (theme === 'dark' ? dark : light);
    const textPrimary = tc('text-[var(--text-primary)]', 'text-[var(--text-primary)]');
    const textSecondary = tc('text-[var(--text-muted)]', 'text-[var(--text-secondary)]');
    const textMuted = tc('text-[var(--text-muted)]', 'text-[var(--text-muted)]');
    const cardBase = 'bg-[var(--surface-raised)] border-[var(--border-subtle)]';

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            {user && <Dashboard />}
            {!user && (
                <AppMessage variant="info" className="flex-col items-center justify-between md:flex-row">
                    <div className="flex items-center gap-4 text-center md:text-left">
                        <div className="w-12 h-12 bg-[var(--accent)] rounded-[var(--radius-lg)] flex items-center justify-center text-[var(--accent-contrast)] text-2xl shadow-lg shadow-[0_0_10px_var(--accent-glow)]">
                            👤
                        </div>
                        <div>
                            <h3 className={`font-black ${textPrimary}`}>Mode Tamu (Guest)</h3>
                            <p className="text-xs text-[var(--accent)] font-bold uppercase tracking-wider">Data hanya tersimpan di browser ini</p>
                        </div>
                    </div>
                </AppMessage>
            )}

            {error && (
                <AppMessage variant="warning">
                    {error}
                </AppMessage>
            )}

            {/* Overview Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Total Attempts */}
                <div className={`rounded-[var(--radius-lg)] border-2 p-6 flex flex-col justify-center items-center transition-colors ${cardBase}`}>
                    <div className="w-12 h-12 bg-[var(--accent-surface)] text-[var(--accent)] rounded-[var(--radius-lg)] flex items-center justify-center mb-4">
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>
                    </div>
                    <div className={`text-4xl font-black mb-1 transition-colors ${textPrimary}`}>{totalExercises}</div>
                    <div className={`text-xs font-black uppercase tracking-widest transition-colors ${textMuted}`}>Total Soal</div>
                    <p className={`text-xs mt-2 text-center transition-colors ${textMuted}`}>soal yang sudah dikerjakan</p>
                </div>

                {/* Overall Accuracy */}
                {analytics ? (
                        <div className={`rounded-[var(--radius-lg)] border-2 p-6 flex flex-col justify-center items-center transition-colors ${cardBase}`}>
                            <div className={`w-12 h-12 rounded-[var(--radius-lg)] flex items-center justify-center mb-4 ${accuracy >= 80 ? 'bg-[var(--success-surface)] text-[var(--success)]' : accuracy >= 50 ? 'bg-[var(--accent-surface)] text-[var(--accent)]' : 'bg-[var(--accent-surface)] text-[var(--accent)]'}`}>
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>
                            </div>
                            <div className={`text-4xl font-black mb-1 ${accuracy >= 80 ? 'text-[var(--success)]' : accuracy >= 50 ? 'text-[var(--accent)]' : 'text-[var(--accent)]'}`}>{accuracy}%</div>
                            <div className={`text-sm font-black mb-2 ${accuracy === 100 ? 'text-[var(--accent)]' : accuracy >= 90 ? 'text-[var(--success)]' : accuracy >= 80 ? 'text-[var(--accent)]' : accuracy >= 50 ? 'text-[var(--accent)]' : 'text-[var(--accent)]'}`}>
                                {accuracy === 100 ? 'Sangat Baik' : accuracy >= 90 ? 'Baik Sekali' : accuracy >= 80 ? 'Baik' : accuracy >= 50 ? 'Cukup Baik' : 'Perbaiki Lagi'}
                            </div>
                            <div className={`text-xs font-black uppercase tracking-widest mb-3 transition-colors ${textMuted}`}>Akurasi</div>
                            <div className={`w-full rounded-full h-2 ${tc('bg-[var(--surface-overlay)]', 'bg-[var(--surface-raised)]')}`}>
                                <div className={`h-2 rounded-full transition-all duration-700 ${accuracy >= 80 ? 'bg-[var(--success)]' : accuracy >= 50 ? 'bg-[var(--accent)]' : 'bg-[var(--accent)]'}`} style={{ width: `${Math.min(Math.max(accuracy, 0), 100)}%` }} />
                            </div>
                        </div>
                    ) : (
                        <div className="flex items-center justify-center h-32">
                            <svg className="animate-spin h-12 w-12 text-[var(--accent)]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"/></svg>
                        </div>
                    )}

                {/* CTA Card */}
                <div className={`rounded-[var(--radius-lg)] border-2 p-6 flex flex-col justify-center items-center text-center transition-colors ${tc('bg-[var(--accent-surface)] border-[var(--accent-border)]', 'bg-[var(--accent-surface)] border-[var(--accent-border)]')}`}>
                    <div className="text-3xl mb-3">🎯</div>
                    <div className={`text-lg font-black mb-2 transition-colors ${tc('text-[var(--accent)]', 'text-[var(--accent)]')}`}>Tingkatkan Terus!</div>
                    <p className={`text-sm mb-4 transition-colors ${tc('text-[var(--accent)]', 'text-[var(--accent)]')}`}>Konsisten berlatih adalah kunci menguasai Bahasa Jepang.</p>
                    <Link href="/practice" className="bg-[var(--accent)] text-[var(--accent-contrast)] px-5 py-2 rounded-[var(--radius-lg)] text-sm font-black hover:bg-[var(--accent-hover)] hover:scale-[1.03] transition-all shadow-lg shadow-[0_0_10px_var(--accent-glow)]">
                        Mulai Latihan →
                    </Link>
                </div>
            </div>

            {/* Akurasi per Level JLPT */}
            <div className={`p-6 rounded-[var(--radius-lg)] border-2 transition-colors ${cardBase}`}>
                <div className="flex items-center justify-between gap-3 mb-4">
                    <h2 className={`text-xl font-black flex items-center gap-2.5 transition-colors ${textPrimary}`}>
                        <span className="bg-[var(--accent)] text-[var(--accent-contrast)] p-1.5 rounded-[var(--radius-lg)] shadow-sm shadow-[0_0_10px_var(--accent-glow)]">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 002 2h2a2 2 0 002-2z" />
                            </svg>
                        </span>
                        Akurasi per Level JLPT
                    </h2>
                    <Link href="/practice" className="text-xs font-black text-[var(--accent)] hover:underline">
                        Latihan Sekarang →
                    </Link>
                </div>

                {levelStats.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                        {levelStats.map((stat) => (
                            <div
                                key={stat.level}
                                className={`p-4 rounded-[var(--radius-lg)] border transition-all flex flex-col ${tc('bg-[var(--surface)] border-[var(--accent-border)]', 'bg-[var(--surface-raised)] border-[var(--border-subtle)]')}`}
                            >
                                <div className="flex items-center justify-between mb-2">
                                    <span className={`text-xs font-black uppercase tracking-widest ${textMuted}`}>
                                        N{stat.level}
                                    </span>
                                    <span className={`text-[11px] font-bold ${textMuted}`}>{stat.total} soal</span>
                                </div>
                                <div className={`text-2xl font-black mb-2 ${stat.accuracy >= 80 ? 'text-[var(--success)]' : stat.accuracy >= 50 ? 'text-[var(--warning)]' : 'text-[var(--accent)]'}`}>
                                    {Math.round(stat.accuracy)}%
                                </div>
                                <div className={`w-full rounded-full h-1.5 mb-3 ${tc('bg-[var(--surface-overlay)]', 'bg-[var(--surface-muted)]')}`}>
                                    <div
                                        className={`h-1.5 rounded-full ${stat.accuracy >= 80 ? 'bg-[var(--success)]' : stat.accuracy >= 50 ? 'bg-[var(--warning)]' : 'bg-[var(--accent)]'}`}
                                        style={{ width: `${Math.min(Math.max(stat.accuracy, 0), 100)}%` }}
                                    />
                                </div>
                                <Link
                                    href={`/practice?level=${stat.level}`}
                                    className="mt-auto text-[11px] font-black text-[var(--accent)] hover:underline"
                                >
                                    Latih N{stat.level} →
                                </Link>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className={`text-sm ${textSecondary}`}>
                        Belum ada data level. Selesaikan beberapa soal latihan untuk melihat akurasi per level JLPT kamu.
                    </p>
                )}
            </div>

            {/* Insights & Learning Recommendations */}
            <div className="space-y-6">
                <h2 className={`text-2xl font-black flex items-center gap-3 transition-colors ${textPrimary}`}>
                    <span className="bg-[var(--info)] text-[var(--accent-contrast)] p-2 rounded-[var(--radius-lg)] shadow-lg shadow-[0_0_10px_var(--info-glow)]">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                    </span>
                    Saran Belajar & Insight
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className={`p-6 rounded-[var(--radius-lg)] border-2 shadow-sm transition-all hover:shadow-md group ${cardBase}`}>
                        <div className="w-12 h-12 rounded-[var(--radius-lg)] bg-[var(--warning-surface)] dark:bg-[var(--warning-surface)] flex items-center justify-center text-[var(--warning)] mb-4 group-hover:scale-110 transition-transform">
                            <span className="font-black text-xl">N</span>
                        </div>
                        <h3 className={`font-black text-lg mb-2 transition-colors ${textPrimary}`}>
                            {weakestLevel ? `Fokus JLPT N${weakestLevel.level}` : 'Siap Latihan?'}
                        </h3>
                        <p className={`text-sm leading-relaxed transition-colors ${textSecondary}`}>
                            {weakestLevel
                                ? `Akurasi kamu di N${weakestLevel.level} masih ${Math.round(weakestLevel.accuracy)}%. Cobalah fokus pada kosa kata dasar di level ini untuk meningkatkan skor.`
                                : 'Belum ada data yang cukup. Mulailah latihan untuk mendapatkan rekomendasi belajar yang akurat.'}
                        </p>
                    </div>

                    <div className={`p-6 rounded-[var(--radius-lg)] border-2 shadow-sm transition-all hover:shadow-md group ${cardBase}`}>
                        <div className="w-12 h-12 rounded-[var(--radius-lg)] bg-[var(--accent-surface)] dark:bg-[var(--accent-surface)] flex items-center justify-center text-[var(--accent)] mb-4 group-hover:scale-110 transition-transform">
                            <span className="font-black text-xl">あ</span>
                        </div>
                        <h3 className={`font-black text-lg mb-2 transition-colors ${textPrimary}`}>
                            {topMistakes[0] ? `Perbaiki "${topMistakes[0].character}"` : 'Huruf & Kana'}
                        </h3>
                        <p className={`text-sm leading-relaxed transition-colors ${textSecondary}`}>
                            {topMistakes[0]
                                ? `Kamu sering salah pada "${topMistakes[0].character}" (${topMistakes[0].count} kali). ${topMistakes[0].type === 'kanji' ? 'Review radikal dan cara baca onyomi-nya.' : 'Pelajari kembali konteks penggunaan kata ini.'}`
                                : 'Latihan rutin akan membantu mengidentifikasi huruf atau kana yang sulit bagi kamu.'}
                        </p>
                    </div>
                </div>
            </div>

            {/* Quick Link Navigation */}
            <div className={`p-6 rounded-[var(--radius-lg)] border-2 transition-colors ${cardBase}`}>
                <h3 className={`font-black text-lg mb-4 transition-colors ${textPrimary}`}>Menu Detail Analisis</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <Link href="/dashboard/kakitori" className="p-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] dark:border-[var(--accent-border)] text-center hover:bg-[var(--accent-surface)] transition-colors">
                        🎧 Analisis Dikte
                    </Link>
                    <Link href="/dashboard/mistakes" className="p-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] dark:border-[var(--accent-border)] text-center hover:bg-[var(--accent-surface)] transition-colors">
                        ⚠️ Daftar Kesalahan
                    </Link>
                    <Link href="/dashboard/history" className="p-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] dark:border-[var(--accent-border)] text-center hover:bg-[var(--accent-surface)] transition-colors">
                        📜 Riwayat Latihan
                    </Link>
                    {!user ? (
                        <button
                            type="button"
                            disabled
                            aria-disabled="true"
                            aria-label="Login untuk mengelola data"
                            title="Login untuk mengelola data"
                            className="p-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] dark:border-[var(--accent-border)] text-center opacity-60 cursor-not-allowed bg-[var(--surface-raised)] dark:bg-[var(--accent-surface)]"
                        >
                            ⚙️ Manajemen Data
                        </button>
                    ) : (
                        <Link href="/dashboard/data" className="p-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] dark:border-[var(--accent-border)] text-center hover:bg-[var(--accent-surface)] transition-colors">
                            ⚙️ Manajemen Data
                        </Link>
                    )}
                </div>
            </div>
        </div>
    );
}