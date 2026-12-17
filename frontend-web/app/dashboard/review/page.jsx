'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Bookmark, BookOpen, Check, RotateCcw, Sparkles } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { API_URL } from '@/lib/api-config';
import { requestJson } from '@/lib/api-client';
import { getDueVocabulary, getReviewSuggestions, getTotalMistakeCount } from '@/lib/review-queue';
import { getSRSStats } from '@/lib/srs';
import { resolveContentId } from '@/lib/api';
import { appToast as toast } from '@/components/common/AppMessage';
import KanjiDetailModal from '@/components/kanji/KanjiDetailModal';
import KotobaDetailModal from '@/components/kotoba/KotobaDetailModal';
import BunpoDetailModal from '@/components/bunpo/BunpoDetailModal';

export default function DailyReviewPage() {
    const { authenticatedFetch } = useAuth();
    const [vocabulary, setVocabulary] = useState([]);
    const [mistakes, setMistakes] = useState([]);
    const [bookmarks, setBookmarks] = useState([]);
    const [srsDueCount, setSrsDueCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [revealedId, setRevealedId] = useState(null);
    const [submittingId, setSubmittingId] = useState(null);
    const [openingKey, setOpeningKey] = useState(null);
    const [detail, setDetail] = useState(null);

    const loadReviewData = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [savedVocabulary, analytics, savedBookmarks] = await Promise.all([
                requestJson(`${API_URL}/learning/my-vocabulary`, { cache: 'no-store' }, authenticatedFetch),
                requestJson(`${API_URL}/learning/practice/analytics`, { cache: 'no-store' }, authenticatedFetch),
                requestJson(`${API_URL}/learning/bookmarks`, { cache: 'no-store' }, authenticatedFetch),
            ]);
            setVocabulary(Array.isArray(savedVocabulary) ? savedVocabulary : []);
            setMistakes(Array.isArray(analytics?.wrong_stats) ? analytics.wrong_stats : []);
            setBookmarks(Array.isArray(savedBookmarks) ? savedBookmarks : []);
        } catch (loadError) {
            setError(loadError.message || 'Antrean review gagal dimuat.');
        } finally {
            setLoading(false);
        }
    }, [authenticatedFetch]);

    useEffect(() => {
        loadReviewData();
    }, [loadReviewData]);

    useEffect(() => {
        const updateSrsCount = () => setSrsDueCount(getSRSStats().dueCount);
        updateSrsCount();
        window.addEventListener('jbook:srs_updated', updateSrsCount);
        return () => window.removeEventListener('jbook:srs_updated', updateSrsCount);
    }, []);

    const dueVocabulary = useMemo(() => getDueVocabulary(vocabulary), [vocabulary]);

    const suggestions = useMemo(
        () => getReviewSuggestions(mistakes, bookmarks, dueVocabulary),
        [mistakes, bookmarks, dueVocabulary],
    );
    const activeEntry = dueVocabulary[0] || null;
    const totalMistakes = useMemo(() => getTotalMistakeCount(mistakes), [mistakes]);

    const submitReview = async (correct) => {
        if (!activeEntry || submittingId !== null) return;
        setSubmittingId(activeEntry.id);
        try {
            const updatedEntry = await requestJson(
                `${API_URL}/learning/my-vocabulary/${activeEntry.id}/review`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ correct }),
                },
                authenticatedFetch,
            );
            setVocabulary((current) => current.map((entry) => (
                entry.id === updatedEntry.id ? updatedEntry : entry
            )));
            setRevealedId(null);
            toast.success(correct ? 'Bagus, kosakata dijadwalkan kembali.' : 'Tidak apa-apa, kosakata akan muncul lagi besok.');
        } catch (reviewError) {
            toast.error(reviewError.message || 'Jawaban review gagal disimpan.');
        } finally {
            setSubmittingId(null);
        }
    };

    const openSuggestion = async (suggestion) => {
        setOpeningKey(suggestion.key);
        try {
            const id = suggestion.contentId || await resolveContentId(suggestion.type, suggestion.title);
            if (!id) {
                toast.error(`Detail untuk "${suggestion.title}" tidak ditemukan.`);
                return;
            }
            setDetail({ id, type: suggestion.type });
        } catch (openError) {
            toast.error(openError.message || 'Materi gagal dibuka.');
        } finally {
            setOpeningKey(null);
        }
    };

    return (
        <section aria-labelledby="daily-review-title" className="space-y-6">
            <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                            <Sparkles aria-hidden="true" className="h-4 w-4" />
                            Sesi belajar personal
                        </p>
                        <h2 id="daily-review-title" className="mt-2 text-2xl font-bold text-slate-950 dark:text-white">
                            Review Hari Ini
                        </h2>
                        <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                            Mulai dari kosakata yang jatuh tempo, lalu tinjau kembali materi yang sering salah atau kamu simpan.
                        </p>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center sm:min-w-64">
                        <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-900">
                            <p className="text-xl font-bold tabular-nums text-slate-950 dark:text-white">{loading ? '—' : dueVocabulary.length}</p>
                            <p className="text-xs text-slate-600 dark:text-slate-400">Kosakata</p>
                        </div>
                        <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-900">
                            <p className="text-xl font-bold tabular-nums text-slate-950 dark:text-white">{srsDueCount}</p>
                            <p className="text-xs text-slate-600 dark:text-slate-400">Kartu SRS</p>
                        </div>
                        <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-900">
                            <p className="text-xl font-bold tabular-nums text-slate-950 dark:text-white">{loading ? '—' : suggestions.length}</p>
                            <p className="text-xs text-slate-600 dark:text-slate-400">Materi pilihan</p>
                        </div>
                    </div>
                </div>
            </header>

            {error && (
                <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900 sm:flex-row sm:items-center sm:justify-between dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
                    <p className="text-sm">{error}</p>
                    <button
                        type="button"
                        onClick={loadReviewData}
                        className="min-h-11 rounded-lg border border-current px-4 text-sm font-semibold"
                    >
                        Coba lagi
                    </button>
                </div>
            )}

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
                <section aria-labelledby="vocabulary-review-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-950">
                    <div className="mb-5 flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">Antrean prioritas</p>
                            <h3 id="vocabulary-review-heading" className="mt-1 text-lg font-bold text-slate-950 dark:text-white">Kosakata jatuh tempo</h3>
                        </div>
                        <BookOpen aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                    </div>

                    {loading ? (
                        <div className="h-48 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-900" aria-label="Memuat kosakata review" />
                    ) : activeEntry ? (
                        <div className="rounded-xl border border-slate-200 p-5 dark:border-slate-800 sm:p-7">
                            <div className="flex items-center justify-between gap-3">
                                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
                                    {activeEntry.next_review_date ? `Jatuh tempo ${activeEntry.next_review_date}` : 'Belum pernah direview'}
                                </span>
                                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">N{activeEntry.vocabulary.jlpt_level}</span>
                            </div>
                            <p className="mt-7 text-center font-japanese text-4xl font-bold text-slate-950 dark:text-white">
                                {activeEntry.vocabulary.word}
                            </p>
                            {revealedId === activeEntry.id ? (
                                <div className="mt-4 space-y-1 text-center">
                                    <p className="font-japanese text-lg text-slate-700 dark:text-slate-300">{activeEntry.vocabulary.reading}</p>
                                    <p className="text-base font-semibold text-slate-950 dark:text-white">{activeEntry.vocabulary.meaning}</p>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setRevealedId(activeEntry.id)}
                                    className="mx-auto mt-6 flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
                                >
                                    Lihat jawaban
                                </button>
                            )}
                            {revealedId === activeEntry.id && (
                                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <button
                                        type="button"
                                        onClick={() => submitReview(false)}
                                        disabled={submittingId !== null}
                                        className="min-h-12 rounded-lg border border-rose-300 px-4 text-sm font-semibold text-rose-800 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900 dark:text-rose-200 dark:hover:bg-rose-950/40"
                                    >
                                        Belum ingat
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => submitReview(true)}
                                        disabled={submittingId !== null}
                                        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                                    >
                                        <Check aria-hidden="true" className="h-4 w-4" />
                                        Sudah ingat
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center dark:border-slate-700">
                            <Check aria-hidden="true" className="mx-auto h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                            <p className="mt-2 font-semibold text-slate-950 dark:text-white">Tidak ada kosakata yang jatuh tempo.</p>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Tambahkan kosakata ke koleksi dari halaman Kotoba untuk membangun antrean.</p>
                            <Link href="/kotoba" className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800">
                                Jelajahi Kotoba
                            </Link>
                        </div>
                    )}
                </section>

                <aside className="space-y-4">
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
                        <div className="flex items-center gap-2">
                            <RotateCcw aria-hidden="true" className="h-4 w-4 text-blue-700 dark:text-blue-300" />
                            <h3 className="font-bold text-slate-950 dark:text-white">Kartu SRS</h3>
                        </div>
                        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                            {srsDueCount > 0 ? `${srsDueCount} kartu lokal sudah siap diulang.` : 'Belum ada kartu SRS yang jatuh tempo.'}
                        </p>
                        <Link
                            href="/practice?play=true&mode=srs"
                            className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
                        >
                            {srsDueCount > 0 ? 'Mulai review SRS' : 'Buka latihan'}
                        </Link>
                    </section>

                    <section aria-labelledby="suggestions-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
                        <div className="mb-3 flex items-center gap-2">
                            <AlertTriangle aria-hidden="true" className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                            <h3 id="suggestions-heading" className="font-bold text-slate-950 dark:text-white">Materi untuk ditinjau</h3>
                        </div>
                        <p className="mb-4 text-xs text-slate-600 dark:text-slate-400">
                            {totalMistakes} jawaban salah dan {bookmarks.length} bookmark dipakai sebagai petunjuk prioritas.
                        </p>
                        {loading ? (
                            <p className="text-sm text-slate-500 dark:text-slate-400">Memuat rekomendasi...</p>
                        ) : suggestions.length > 0 ? (
                            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                                {suggestions.map((suggestion) => (
                                    <li key={suggestion.key} className="flex items-center gap-3 py-3">
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-semibold text-slate-950 dark:text-white">{suggestion.title}</p>
                                            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                                                {suggestion.reasons.join(' · ')}
                                                {suggestion.mistakeCount > 0 ? ` · ${suggestion.mistakeCount}×` : ''}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => openSuggestion(suggestion)}
                                            disabled={openingKey === suggestion.key}
                                            className="min-h-11 shrink-0 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
                                        >
                                            {openingKey === suggestion.key ? 'Memuat…' : 'Buka'}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                                Belum ada kesalahan atau bookmark untuk dijadikan prioritas.
                            </div>
                        )}
                        <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
                            <Link href="/dashboard/mistakes" className="inline-flex min-h-11 items-center gap-2 text-blue-700 hover:underline dark:text-blue-300">
                                <AlertTriangle aria-hidden="true" className="h-4 w-4" /> Daftar kesalahan
                            </Link>
                            <Link href="/dashboard/bookmarks" className="inline-flex min-h-11 items-center gap-2 text-blue-700 hover:underline dark:text-blue-300">
                                <Bookmark aria-hidden="true" className="h-4 w-4" /> Semua bookmark
                            </Link>
                        </div>
                    </section>
                </aside>
            </div>

            {detail?.type === 'kanji' && <KanjiDetailModal id={detail.id} onClose={() => setDetail(null)} />}
            {(detail?.type === 'vocab' || detail?.type === 'kotoba') && <KotobaDetailModal id={detail.id} onClose={() => setDetail(null)} />}
            {(detail?.type === 'grammar' || detail?.type === 'bunpo') && <BunpoDetailModal id={detail.id} onClose={() => setDetail(null)} />}
        </section>
    );
}
