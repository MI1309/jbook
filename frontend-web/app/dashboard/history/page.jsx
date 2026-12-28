'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { getUserAnalytics, resolveContentId } from '@/lib/api';
import { getGuestAnalytics } from '@/lib/local-analytics';
import Link from 'next/link';
import KanjiDetailModal from '@/components/kanji/KanjiDetailModal';
import KotobaDetailModal from '@/components/kotoba/KotobaDetailModal';
import BunpoDetailModal from '@/components/bunpo/BunpoDetailModal';
import { appToast as toast } from '@/components/common/AppMessage';
import ContextualHelp from '@/components/common/ContextualHelp';
import { diffStrings } from '@/lib/utils';
import * as wanakana from 'wanakana';
import Pagination from '@/components/common/Pagination';

// fungsi untuk menampilkan history page
export default function HistoryPage() {
    const { user, loading } = useAuth();
    const { theme, mounted } = useTheme();
    const [analytics, setAnalytics] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [detailView, setDetailView] = useState(null);
    const [filterType, setFilterType] = useState('all');
    const [sortBy, setSortBy] = useState('count'); // 'count' | 'alpha'
    const [page, setPage] = useState(1);
    const PAGE_SIZE = 15;

    // Resolve a content ID from its character using the API.
    const handleOpenMistake = async (mistake) => {
        try {
            const targetType = mistake.type === 'kakitori' ? 'vocab' : mistake.type;
            let id = await resolveContentId(targetType, mistake.character);

            // Jika bertipe kakitori dan tidak ketemu di vocab, coba cari di kanji apabila panjang karakter = 1
            if (!id && mistake.type === 'kakitori' && mistake.character?.length === 1) {
                id = await resolveContentId('kanji', mistake.character);
                if (id) {
                    setDetailView({ id, type: 'kanji' });
                    return;
                }
            }

            if (id) {
                setDetailView({ id, type: targetType });
            } else {
                toast.error(`Detail untuk "${mistake.character}" tidak ditemukan.`, {
                    position: "bottom-center",
                    theme: theme === 'dark' ? 'dark' : 'colored'
                });
            }
        } catch (err) {
            console.error('[jbook] handleOpenMistake error:', err);
        }
    };

    // Fetch analytics from the API for logged-in users or local guest history.
    const fetchAnalytics = useCallback(async () => {
        setIsLoading(true);
        try {
            if (user) {
                const data = await getUserAnalytics();
                setAnalytics(data);
            } else {
                const data = getGuestAnalytics();
                setAnalytics(data);
            }
        } catch (err) {
            console.error("Error fetching analytics:", err);
        } finally {
            setIsLoading(false);
        }
    }, [user]);

    useEffect(() => {
        if (!loading) {
            fetchAnalytics();
        }
    }, [user, loading, fetchAnalytics]);

    const textColor = !mounted ? 'text-[var(--text-primary)]' : ('text-[var(--text-primary)]');
    const subTextColor = !mounted ? 'text-[var(--text-muted)]' : (theme === 'dark' ? 'text-[var(--text-muted)]' : 'text-[var(--text-muted)]');
    const cardBg = !mounted ? 'bg-[var(--surface-raised)]' : (theme === 'dark' ? 'bg-[var(--surface)]' : 'bg-[var(--surface-raised)]');
    const borderStyle = !mounted ? 'border-[var(--border-subtle)]' : (theme === 'dark' ? 'border-[var(--accent-border)]' : 'border-[var(--border-subtle)]');
    const pageBg = !mounted ? 'bg-[var(--surface-raised)]' : (theme === 'dark' ? 'bg-[var(--surface)]' : 'bg-[var(--surface-raised)]');

    // fungsi untuk mengembalikan label dari tipe salah
    const getMistakeTypeLabel = (type) => {
        switch (type) {
            case 'kanji': return 'Kanji';
            case 'vocab':
            case 'kotoba': return 'Kotoba';
            case 'grammar':
            case 'bunpo': return 'Bunpo';
            case 'kakitori': return 'Kakitori';
            default: return 'Lainnya';
        }
    };

    // Helper untuk mengembalikan kelas theme berdasarkan theme dan mounted
    const tc = (dark, light) => !mounted ? light : (theme === 'dark' ? dark : light);
    const cardBase = tc('bg-[var(--surface)] border-[var(--accent-border)]', 'bg-[var(--surface-raised)] border-[var(--border-subtle)]');

    // fungsi untuk mengembalikan kakitori stats dari analytics
    const kakitoriStats = analytics?.kakitori_stats || null;
    const hasKakitoriData = kakitoriStats && kakitoriStats.recent_details && kakitoriStats.recent_details.length > 0;
    const wrongKakitoriDetails = kakitoriStats?.recent_details?.filter(d => !d.is_correct) || [];

    const rawMistakes = analytics?.wrong_stats || [];

    // mengelompokkan data yang sama (karakter & tipe sama) agar tidak double
    const groupedMistakes = rawMistakes.reduce((acc, current) => {
        // Konsistensi tipe: pastikan 'bunpo' diperlakukan sebagai 'grammar'
        const type = current.type === 'bunpo' ? 'grammar' : current.type;
        const key = `${type}-${current.character}`;

        if (!acc[key]) {
            acc[key] = { ...current, type, count: current.count || 0, _fromRaw: true };
        } else {
            acc[key].count += (current.count || 0);
        }
        return acc;
    }, {});

    // Masukkan data salah Kakitori ke groupedMistakes agar tampil di "Semua"
    wrongKakitoriDetails.forEach(d => {
        const key = `kakitori-${d.character}`;
        if (!groupedMistakes[key]) {
            groupedMistakes[key] = {
                ...d,
                type: 'kakitori',
                count: 1,
            };
        } else {
            if (!groupedMistakes[key]._fromRaw) {
                groupedMistakes[key].count += 1;
            }
            // Selalu simpan detail yang paling baru berdasarkan timestamp
            if (!groupedMistakes[key].timestamp || new Date(d.timestamp) > new Date(groupedMistakes[key].timestamp)) {
                groupedMistakes[key].timestamp = d.timestamp;
                groupedMistakes[key].answer_given = d.answer_given;
                groupedMistakes[key].reading = d.reading;
            }
        }
    });

    const allMistakes = Object.values(groupedMistakes);
    const totalSalah = allMistakes.reduce((sum, m) => sum + (m.count || 0), 0);
    const filtered = filterType === 'all'
        ? allMistakes
        : allMistakes.filter(m => {
            if (filterType === 'grammar') return m.type === 'grammar' || m.type === 'bunpo';
            if (filterType === 'vocab') return m.type === 'vocab' || m.type === 'kotoba';
            return m.type === filterType;
        });
    const sorted = [...filtered].sort((a, b) =>
        sortBy === 'count' ? b.count - a.count : a.character.localeCompare(b.character)
    );

    // Reset pagination when filter/sort changes or data updates
    useEffect(() => {
        setPage(1);
    }, [filterType, sortBy, analytics]);

    const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const pageStart = (currentPage - 1) * PAGE_SIZE;
    const pagedMistakes = sorted.slice(pageStart, pageStart + PAGE_SIZE);

    if (loading || isLoading) {
        return (
            <div className={`min-h-screen ${pageBg} flex items-center justify-center`}>
                <div className="flex flex-col items-center gap-4">
                    <div className="animate-spin w-10 h-10 rounded-full border-4 border-[var(--accent-border)] border-t-transparent"></div>
                    <p className={`text-xs font-black uppercase tracking-widest animate-pulse ${subTextColor}`}>Memuat histori...</p>
                </div>
            </div>
        );
    }

    // render halaman history
    return (
        <div className="animate-in fade-in duration-500 space-y-6">

            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                    <h2 className={`text-xl font-black transition-colors ${textColor}`}>
                        Histori <span className="text-[var(--accent)]">Kesalahan</span>
                    </h2>
                    <p className={`mt-2 text-xs font-bold transition-colors ${subTextColor}`}>
                        {allMistakes.length > 0
                            ? `${allMistakes.length} materi yang pernah salah kamu jawab`
                            : 'Belum ada riwayat kesalahan'}
                    </p>
                </div>

                {/* badges */}
                <div className="flex gap-3 flex-wrap">
                    <div className={`px-4 py-2 rounded-[var(--radius-lg)] border ${cardBg} ${borderStyle} text-center min-w-[80px]`}>
                        <div className="text-2xl font-black text-[var(--accent)]">{analytics?.total_attempts || 0}</div>
                        <div className={`text-[9px] font-black uppercase tracking-widest ${subTextColor}`}>Total Soal</div>
                    </div>
                    <div className={`px-4 py-2 rounded-[var(--radius-lg)] border ${cardBg} ${borderStyle} text-center min-w-[80px]`}>
                        <div className="text-2xl font-black text-[var(--accent)]">{analytics?.accuracy || 0}%</div>
                        <div className={`flex items-center justify-center gap-1 text-[9px] font-black uppercase tracking-widest ${subTextColor}`}>
                            <span>Akurasi</span>
                            <ContextualHelp title="Apa itu akurasi?" align="end">
                                Persentase jawaban benar dari seluruh soal yang dihitung pada periode ini.
                            </ContextualHelp>
                        </div>
                    </div>
                    <div className={`px-4 py-2 rounded-[var(--radius-lg)] border ${cardBg} ${borderStyle} text-center min-w-[80px]`}>
                        <div className="text-2xl font-black text-[var(--accent)]">{totalSalah}</div>
                        <div className={`text-[9px] font-black uppercase tracking-widest ${subTextColor}`}>Total Salah</div>
                    </div>
                    <div className={`px-4 py-2 rounded-[var(--radius-lg)] border ${cardBg} ${borderStyle} text-center min-w-[80px]`}>
                        <div className="text-2xl font-black text-[var(--accent)]">{allMistakes.length}</div>
                        <div className={`text-[9px] font-black uppercase tracking-widest ${subTextColor}`}>Materi Salah</div>
                    </div>
                </div>
            </div>

                {/* filter & pengurutan */}
                {true && (
                    <div className={`${cardBg} border ${borderStyle} rounded-[var(--radius-lg)] p-4 mb-6 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between transition-colors`}>
                        {/* filter tipe */}
                        <div className="flex gap-2 flex-wrap">
                            {[
                                { id: 'all', label: 'Semua' },
                                { id: 'kanji', label: 'Kanji' },
                                { id: 'vocab', label: 'Kotoba' },
                                { id: 'grammar', label: 'Bunpo' },
                                { id: 'kakitori', label: 'Kakitori' },
                            ].map(f => (
                                <button
                                    key={f.id}
                                    onClick={() => {
                                        setFilterType(f.id);
                                        setPage(1);
                                    }}
                                    className={`px-4 py-1.5 rounded-[var(--radius-lg)] text-[10px] font-black uppercase tracking-widest transition-all ${
                                        filterType === f.id
                                            ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-md shadow-[0_0_10px_var(--accent-glow)]'
                                            : `${theme === 'dark' ? 'bg-[var(--accent-surface)] text-[var(--text-muted)] hover:text-[var(--accent)]' : 'bg-[var(--surface-raised)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)]'}`
                                    }`}
                                >
                                    {f.label}
                                </button>
                            ))}
                        </div>

                        {/* Sort */}
                        <div className="flex items-center gap-2">
                            <span className={`text-[10px] font-black uppercase tracking-widest ${subTextColor}`}>Urutkan:</span>
                            <button
                                onClick={() => setSortBy('count')}
                                className={`px-3 py-1 rounded-[var(--radius-md)] text-[10px] font-black uppercase tracking-widest transition-all ${sortBy === 'count' ? 'bg-[var(--accent)] text-[var(--accent-contrast)]' : `${subTextColor} hover:text-[var(--accent)]`}`}
                            >
                                Terbanyak
                            </button>
                            <button
                                onClick={() => setSortBy('alpha')}
                                className={`px-3 py-1 rounded-[var(--radius-md)] text-[10px] font-black uppercase tracking-widest transition-all ${sortBy === 'alpha' ? 'bg-[var(--accent)] text-[var(--accent-contrast)]' : `${subTextColor} hover:text-[var(--accent)]`}`}
                            >
                                A–Z
                            </button>
                        </div>
                    </div>
                )}

                {/* Mistake List (Non-Kakitori) */}
                {filterType !== 'kakitori' && (
                    pagedMistakes.length > 0 ? (
                        <div className="space-y-3">
                            {pagedMistakes.map((mistake, idx) => {
                                const absoluteIdx = pageStart + idx;

                                if (mistake.type === 'kakitori') {
                                    const correctReading = wanakana.toHiragana(mistake.reading || '');
                                    const userReading = wanakana.toHiragana(mistake.answer_given || '');
                                    const diffs = diffStrings(correctReading, userReading);

                                    return (
                                        <div key={`${mistake.type}-${mistake.character}-${absoluteIdx}`} className={`p-4 rounded-[var(--radius-lg)] border ${theme === 'dark' ? 'bg-[var(--surface)] bg-[var(--surface-raised)]' : 'bg-[var(--surface-raised)] border-[var(--border-subtle)]'}`}>
                                            <div className="flex justify-between items-start mb-2">
                                                <div className="flex items-center gap-2">
                                                    <span className={`text-xl font-black ${textColor}`}>{mistake.character}</span>
                                                    {mistake.timestamp && (
                                                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${theme === 'dark' ? 'bg-[var(--accent-surface)] text-[var(--accent)]' : 'bg-[var(--accent-surface)] text-[var(--accent)]'}`}>
                                                            {new Date(mistake.timestamp).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                                                        </span>
                                                    )}
                                                    <span className={`text-[8px] sm:text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full ${theme === 'dark' ? 'bg-[var(--accent-surface)] text-[var(--accent)]' : 'bg-[var(--accent-surface)] text-[var(--accent)]'}`}>
                                                        Dikte ({mistake.count}x salah)
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <button
                                                        onClick={() => handleOpenMistake(mistake)}
                                                        className="text-[10px] font-black text-[var(--accent)] hover:text-[var(--accent)] flex items-center gap-1 transition-colors"
                                                    >
                                                        Detail →
                                                    </button>
                                                    <span className="text-[10px] font-black text-[var(--danger)] uppercase tracking-widest">
                                                        Salah
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="flex flex-col gap-2">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className={`text-[10px] font-black uppercase tracking-widest ${subTextColor}`}>Analisis:</span>
                                                    <div className="flex items-center gap-0.5 text-lg font-japanese tracking-tighter">
                                                        {diffs.map((d, dIdx) => (
                                                            <span
                                                                key={dIdx}
                                                                className={`px-0.5 rounded-[var(--radius-sm)] ${
                                                                    d.status === 'correct' ? 'text-[var(--success)]' :
                                                                    d.status === 'wrong' ? 'bg-[var(--danger-surface)] text-[var(--danger)] border-b-2 border-[var(--danger-border)]' :
                                                                    d.status === 'missing' ? 'bg-[var(--accent-surface)] text-[var(--accent)] border-b-2 border-dashed border-[var(--accent-border)]' :
                                                                    'bg-[var(--warning-surface)] text-[var(--warning)]'
                                                                }`}
                                                                title={d.status === 'wrong' ? `Harusnya: ${d.char}, Kamu tulis: ${d.userChar}` : ''}
                                                            >
                                                                {d.char || d.userChar}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                                <div className="text-[10px] transition-colors flex gap-2">
                                                    <span className={subTextColor}>Jawaban kamu:</span>
                                                    <span className="font-bold text-[var(--danger)]">{mistake.answer_given || '(kosong)'}</span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                }

                                const typeCardStyle = (() => {
                                    if (mistake.type === 'kanji') {
                                        return theme === 'dark' ? 'bg-[var(--accent-surface)] border-[var(--accent-border)]' : 'bg-[var(--accent-surface)] border-[var(--accent-border)]';
                                    }
                                    if (mistake.type === 'vocab' || mistake.type === 'kotoba') {
                                        return theme === 'dark' ? 'bg-[var(--success-surface)] border-[var(--success-border)]' : 'bg-[var(--success-surface)] border-[var(--success-border)]';
                                    }
                                    if (mistake.type === 'grammar' || mistake.type === 'bunpo') {
                                        return theme === 'dark' ? 'bg-[var(--warning-surface)] border-[var(--warning-border)]' : 'bg-[var(--warning-surface)] border-[var(--warning-border)]';
                                    }
                                    // default for kakitori and others
                                    return theme === 'dark' ? 'bg-[var(--accent-surface)] border-[var(--accent-border)]' : 'bg-[var(--accent-surface)] border-[var(--accent-border)]';
                                })();

                                const typeIconBg = (() => {
                                    if (mistake.type === 'kanji') {
                                        return theme === 'dark' ? 'bg-[var(--accent-surface)]' : 'bg-[var(--accent-surface)]';
                                    }
                                    if (mistake.type === 'vocab' || mistake.type === 'kotoba') {
                                        return theme === 'dark' ? 'bg-[var(--success-surface)]' : 'bg-[var(--success-surface)]';
                                    }
                                    if (mistake.type === 'grammar' || mistake.type === 'bunpo') {
                                        return theme === 'dark' ? 'bg-[var(--warning-surface)]' : 'bg-[var(--warning-surface)]';
                                    }
                                    // default for kakitori and others
                                    return theme === 'dark' ? 'bg-[var(--accent-surface)]' : 'bg-[var(--accent-surface)]';
                                })();

                                return (
                                <button
                                    key={`${mistake.type}-${mistake.character}-${absoluteIdx}`}
                                    onClick={() => handleOpenMistake(mistake)}
                                    className={`w-full flex items-center justify-between group p-3 sm:p-5 rounded-[var(--radius-lg)] border-2 transition-all hover:border-[var(--accent-border)] hover:scale-[1.005] cursor-pointer text-left ${typeCardStyle}`}
                                >
                                    <div className="flex items-center gap-2 sm:gap-5 min-w-0 flex-1 mr-2 sm:mr-4">
                                        {/* Rank badge - hidden on very small screens to save space */}
                                        <div className={`hidden xs:flex w-6 h-6 sm:w-7 sm:h-7 rounded-full items-center justify-center text-[9px] sm:text-[10px] font-black flex-shrink-0 ${absoluteIdx === 0 ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-md shadow-[0_0_10px_var(--accent-glow)]' : absoluteIdx === 1 ? 'bg-[var(--warning)] text-[var(--accent-contrast)]' : absoluteIdx === 2 ? 'bg-[var(--warning)] text-[var(--accent-contrast)]' : (theme === 'dark' ? 'bg-[var(--accent-surface)] text-[var(--text-secondary)]' : 'bg-[var(--surface-raised)] text-[var(--text-muted)]')}`}>
                                            {absoluteIdx + 1}
                                        </div>

                                        {/* Character icon - dynamic width */}
                                        <div className={`h-10 sm:h-12 px-2 min-w-[2.5rem] sm:min-w-[3rem] rounded-[var(--radius-lg)] sm:rounded-2xl ${typeIconBg} ${mistake.type === 'kanji' ? 'text-[var(--chart-4)]' : mistake.type === 'vocab' || mistake.type === 'kotoba' ? 'text-[var(--success)]' : mistake.type === 'grammar' || mistake.type === 'bunpo' ? 'text-[var(--warning)]' : 'text-[var(--accent)]'} flex items-center justify-center font-black flex-shrink-0 shadow-md shadow-[0_0_10px_var(--accent-glow)] group-hover:rotate-3 transition-transform ${
                                            (mistake.character?.length || 0) > 4 ? 'text-xs' : (mistake.character?.length || 0) > 2 ? 'text-sm' : 'text-lg'
                                        }`}>
                                            {mistake.character || '?'}
                                        </div>

                                        <div className="min-w-0 flex-1">
                                            <h3 className={`font-black text-base sm:text-xl leading-none mb-1 truncate transition-colors ${textColor}`}>{mistake.character}</h3>
                                            <div className="flex flex-wrap items-center gap-1 sm:gap-2 mt-1 sm:mt-2">
                                                <span className={`text-[8px] sm:text-[9px] font-black uppercase tracking-widest px-1.5 sm:px-2 py-0.5 rounded-full ${theme === 'dark' ? 'bg-[var(--accent-surface)] text-[var(--accent)]' : 'bg-[var(--accent-surface)] text-[var(--accent)]'}`}>
                                                    {getMistakeTypeLabel(mistake.type)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 sm:gap-4 flex-shrink-0">
                                        <div className="flex flex-col items-end">
                                            <div className="text-lg sm:text-2xl font-black text-[var(--accent)] leading-none">{mistake.count}x</div>
                                            <div className={`text-[8px] sm:text-[10px] font-black uppercase tracking-widest ${subTextColor}`}>salah</div>
                                        </div>
                                        <span className={`text-sm sm:text-xl transition-colors group-hover:text-[var(--accent)] group-hover:translate-x-1 transform transition-transform ${subTextColor}`}>→</span>
                                    </div>
                                </button>
                                );
                            })}
                        </div>
                    ) : (
                        <div className={`${cardBg} border-2 border-dashed ${borderStyle} rounded-3xl py-24 text-center transition-colors`}>
                            <div className="text-6xl mb-6">🎉</div>
                            <h2 className={`text-2xl font-black mb-2 transition-colors ${textColor}`}>
                                {filterType === 'all' ? 'Belum ada kesalahan!' : `Tidak ada kesalahan di ${getMistakeTypeLabel(filterType)}`}
                            </h2>
                            <p className={`text-sm font-bold transition-colors ${subTextColor}`}>
                                {filterType === 'all' ? 'Ayo mulai latihan untuk melihat analisisnya.' : 'Coba filter lain atau mulai latihan baru.'}
                            </p>
                            <Link href="/practice" className="inline-block mt-6 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] font-black px-8 py-3 rounded-[var(--radius-lg)] transition-all shadow-lg shadow-[0_0_10px_var(--accent-glow)]">
                                Mulai Latihan
                            </Link>
                        </div>
                    )
                )}

                {/* Histori Kesalahan Kakitori */}
                {filterType === 'kakitori' && (
                    hasKakitoriData ? (
                        <div className={`rounded-[var(--radius-lg)] border-2 p-6 transition-colors ${cardBase} border ${borderStyle}`}>
                            <div className="space-y-4">
                                {wrongKakitoriDetails.slice(0, 20).map((detail, idx) => {
                                    const correctReading = wanakana.toHiragana(detail.reading || '');
                                    const userReading = wanakana.toHiragana(detail.answer_given || '');
                                    const diffs = diffStrings(correctReading, userReading);

                                    return (
                                        <div key={idx} className={`p-4 rounded-[var(--radius-lg)] border ${theme === 'dark' ? 'bg-[var(--surface)] bg-[var(--surface-raised)]' : 'bg-[var(--surface-raised)] border-[var(--border-subtle)]'}`}>
                                            <div className="flex justify-between items-start mb-2">
                                                <div className="flex items-center gap-2">
                                                    <span className={`text-xl font-black ${textColor}`}>{detail.character}</span>
                                                    <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${theme === 'dark' ? 'bg-[var(--accent-surface)] text-[var(--accent)]' : 'bg-[var(--accent-surface)] text-[var(--accent)]'}`}>
                                                        {new Date(detail.timestamp).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                                                    </span>
                                                </div>
                                                <div className="text-[10px] font-black text-[var(--danger)] uppercase tracking-widest">
                                                    Salah
                                                </div>
                                            </div>

                                            <div className="flex flex-col gap-2">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className={`text-[10px] font-black uppercase tracking-widest ${subTextColor}`}>Analisis:</span>
                                                    <div className="flex items-center gap-0.5 text-lg font-japanese tracking-tighter">
                                                        {diffs.map((d, dIdx) => (
                                                            <span
                                                                key={dIdx}
                                                                className={`px-0.5 rounded-[var(--radius-sm)] ${
                                                                    d.status === 'correct' ? 'text-[var(--success)]' :
                                                                    d.status === 'wrong' ? 'bg-[var(--danger-surface)] text-[var(--danger)] border-b-2 border-[var(--danger-border)]' :
                                                                    d.status === 'missing' ? 'bg-[var(--accent-surface)] text-[var(--accent)] border-b-2 border-dashed border-[var(--accent-border)]' :
                                                                    'bg-[var(--warning-surface)] text-[var(--warning)]'
                                                                }`}
                                                                title={d.status === 'wrong' ? `Harusnya: ${d.char}, Kamu tulis: ${d.userChar}` : ''}
                                                            >
                                                                {d.char || d.userChar}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                                <div className="text-[10px] transition-colors flex gap-2">
                                                    <span className={subTextColor}>Jawaban kamu:</span>
                                                    <span className="font-bold text-[var(--danger)]">{detail.answer_given || '(kosong)'}</span>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                                {wrongKakitoriDetails.length === 0 && (
                                    <div className={`text-center py-4 text-xs font-bold ${subTextColor}`}>
                                        🎉 Bagus! Tidak ada kesalahan kakitori yang tercatat!
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className={`${cardBg} border-2 border-dashed ${borderStyle} rounded-3xl py-24 text-center transition-colors`}>
                            <div className="text-6xl mb-6">📜</div>
                            <h2 className={`text-2xl font-black mb-2 transition-colors ${textColor}`}>
                                Belum ada data kakitori!
                            </h2>
                            <p className={`text-sm font-bold transition-colors ${subTextColor}`}>
                                Coba lakukan latihan kakitori terlebih dahulu!
                            </p>
                            <Link href="/practice" className="inline-block mt-6 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] font-black px-8 py-3 rounded-[var(--radius-lg)] transition-all shadow-lg shadow-[0_0_10px_var(--accent-glow)]">
                                Mulai Latihan Kakitori
                            </Link>
                        </div>
                    )
                )}

        {/* Pagination (only when not Kakitori) */}
        {filterType !== 'kakitori' && sorted.length > PAGE_SIZE && (
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className={`text-[10px] font-black uppercase tracking-widest ${subTextColor}`}>
                    Menampilkan {pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, sorted.length)} dari {sorted.length}
                </div>

                <Pagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    onPageChange={setPage}
                    buttonClassName={theme === 'dark'
                        ? 'bg-[var(--accent-surface)] text-[var(--accent)] border-[var(--accent-border)] hover:bg-[var(--accent-surface)]'
                        : 'bg-[var(--surface-raised)] text-[var(--accent)] border-[var(--border-subtle)] hover:bg-[var(--accent-surface)]'}
                    activeClassName="bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent-border)]"
                />
            </div>
        )}

                {/* Detail View Overlay */}
                {detailView && (
                    <div className="fixed inset-0 z-[110]">
                        {detailView.type === 'kanji' && (
                            <KanjiDetailModal id={detailView.id} onClose={() => setDetailView(null)} />
                        )}
                        {(detailView.type === 'vocab' || detailView.type === 'kotoba') && (
                            <KotobaDetailModal id={detailView.id} onClose={() => setDetailView(null)} />
                        )}
                        {(detailView.type === 'grammar' || detailView.type === 'bunpo') && (
                            <BunpoDetailModal id={detailView.id} onClose={() => setDetailView(null)} />
                        )}
                    </div>
                )}
        </div>
    );
}
