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
import ContextualHelp from '@/components/common/ContextualHelp';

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
            <header className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-5 shadow-sm sm:p-7 dark:border-[var(--border-strong)] dark:bg-[var(--surface-overlay)]">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <p className="flex items-center gap-2 text-sm font-semibold text-[var(--success)] dark:text-[var(--success)]">
                            <Sparkles aria-hidden="true" className="h-4 w-4" />
                            Sesi belajar personal
                        </p>
                        <h2 id="daily-review-title" className="mt-2 text-2xl font-bold text-[var(--text-primary)] dark:text-[var(--text-primary)]">
                            Review Hari Ini
                        </h2>
                        <p className="mt-1 max-w-2xl text-sm text-[var(--text-secondary)] dark:text-[var(--text-muted)]">
                            Mulai dari kosakata yang jatuh tempo, lalu tinjau kembali materi yang sering salah atau kamu simpan.
                        </p>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center sm:min-w-64">
                        <div className="rounded-[var(--radius-lg)] bg-[var(--surface-raised)] p-3 dark:bg-[var(--surface-overlay)]">
                            <p className="text-xl font-bold tabular-nums text-[var(--text-primary)] dark:text-[var(--text-primary)]">{loading ? '—' : dueVocabulary.length}</p>
                            <p className="text-xs text-[var(--text-secondary)] dark:text-[var(--text-muted)]">Kosakata</p>
                        </div>
                        <div className="rounded-[var(--radius-lg)] bg-[var(--surface-raised)] p-3 dark:bg-[var(--surface-overlay)]">
                            <p className="text-xl font-bold tabular-nums text-[var(--text-primary)] dark:text-[var(--text-primary)]">{srsDueCount}</p>
                            <p className="flex items-center justify-center gap-1 text-xs text-[var(--text-secondary)] dark:text-[var(--text-muted)]">
                                <span>Kartu SRS</span>
                                <ContextualHelp title="Apa itu SRS?" align="end">
                                    SRS (Spaced Repetition System) menjadwalkan ulang kosakata berdasarkan jawaban kamu. Semakin mudah diingat, waktu ke review berikutnya semakin panjang.
                                </ContextualHelp>
                            </p>
                        </div>
                        <div className="rounded-[var(--radius-lg)] bg-[var(--surface-raised)] p-3 dark:bg-[var(--surface-overlay)]">
                            <p className="text-xl font-bold tabular-nums text-[var(--text-primary)] dark:text-[var(--text-primary)]">{loading ? '—' : suggestions.length}</p>
                            <p className="text-xs text-[var(--text-secondary)] dark:text-[var(--text-muted)]">Materi pilihan</p>
                        </div>
                    </div>
                </div>
            </header>

            {error && (
                <div role="alert" className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--danger-border)] bg-[var(--danger-surface)] p-4 text-[var(--danger)] sm:flex-row sm:items-center sm:justify-between dark:border-[var(--danger-border)] dark:bg-[var(--danger-surface)] dark:text-[var(--danger)]">
                    <p className="text-sm">{error}</p>
                    <button
                        type="button"
                        onClick={loadReviewData}
                        className="min-h-11 rounded-[var(--radius-md)] border border-current px-4 text-sm font-semibold"
                    >
                        Coba lagi
                    </button>
                </div>
            )}

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
                <section aria-labelledby="vocabulary-review-heading" className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-5 shadow-sm sm:p-6 dark:border-[var(--border-strong)] dark:bg-[var(--surface-overlay)]">
                    <div className="mb-5 flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--success)] dark:text-[var(--success)]">Antrean prioritas</p>
                            <h3 id="vocabulary-review-heading" className="mt-1 text-lg font-bold text-[var(--text-primary)] dark:text-[var(--text-primary)]">Kosakata jatuh tempo</h3>
                        </div>
                        <BookOpen aria-hidden="true" className="h-5 w-5 shrink-0 text-[var(--success)] dark:text-[var(--success)]" />
                    </div>

                    {loading ? (
                        <div className="h-48 animate-pulse rounded-[var(--radius-lg)] bg-[var(--surface-raised)] dark:bg-[var(--surface-overlay)]" aria-label="Memuat kosakata review" />
                    ) : activeEntry ? (
                        <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] p-5 dark:border-[var(--border-strong)] sm:p-7">
                            <div className="flex items-center justify-between gap-3">
                                <span className="rounded-full bg-[var(--success-surface)] px-3 py-1 text-xs font-semibold text-[var(--success)] dark:bg-[var(--success-surface)] dark:text-[var(--success)]">
                                    {activeEntry.next_review_date ? `Jatuh tempo ${activeEntry.next_review_date}` : 'Belum pernah direview'}
                                </span>
                                <span className="text-xs font-medium text-[var(--text-muted)] dark:text-[var(--text-muted)]">N{activeEntry.vocabulary.jlpt_level}</span>
                            </div>
                            <p className="mt-7 text-center font-japanese text-4xl font-bold text-[var(--text-primary)] dark:text-[var(--text-primary)]">
                                {activeEntry.vocabulary.word}
                            </p>
                            {revealedId === activeEntry.id ? (
                                <div className="mt-4 space-y-1 text-center">
                                    <p className="font-japanese text-lg text-[var(--text-secondary)] dark:text-[var(--text-primary)]">{activeEntry.vocabulary.reading}</p>
                                    <p className="text-base font-semibold text-[var(--text-primary)] dark:text-[var(--text-primary)]">{activeEntry.vocabulary.meaning}</p>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setRevealedId(activeEntry.id)}
                                    className="mx-auto mt-6 flex min-h-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-strong)] px-5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] dark:border-[var(--border-strong)] dark:text-[var(--text-primary)] dark:hover:bg-[var(--surface-overlay)]"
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
                                        className="min-h-12 rounded-[var(--radius-md)] border border-[var(--danger-border)] px-4 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger-surface)] disabled:opacity-50 dark:border-[var(--danger-border)] dark:text-[var(--danger)] dark:hover:bg-[var(--danger-surface)]"
                                    >
                                        Belum ingat
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => submitReview(true)}
                                        disabled={submittingId !== null}
                                        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--success)] px-4 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--success)] disabled:opacity-50"
                                    >
                                        <Check aria-hidden="true" className="h-4 w-4" />
                                        Sudah ingat
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] p-6 text-center dark:border-[var(--border-strong)]">
                            <Check aria-hidden="true" className="mx-auto h-8 w-8 text-[var(--success)] dark:text-[var(--success)]" />
                            <p className="mt-2 font-semibold text-[var(--text-primary)] dark:text-[var(--text-primary)]">Tidak ada kosakata yang jatuh tempo.</p>
                            <p className="mt-1 text-sm text-[var(--text-secondary)] dark:text-[var(--text-muted)]">Tambahkan kosakata ke koleksi dari halaman Kotoba untuk membangun antrean.</p>
                            <Link href="/kotoba" className="mt-4 inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] bg-[var(--success)] px-4 text-sm font-semibold text-[var(--accent-contrast)] hover:bg-[var(--success)]">
                                Jelajahi Kotoba
                            </Link>
                        </div>
                    )}
                </section>

                <aside className="space-y-4">
                    <section className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-5 shadow-sm dark:border-[var(--border-strong)] dark:bg-[var(--surface-overlay)]">
                        <div className="flex items-center gap-2">
                            <RotateCcw aria-hidden="true" className="h-4 w-4 text-[var(--accent)] dark:text-[var(--accent)]" />
                            <h3 className="flex items-center gap-1.5 font-bold text-[var(--text-primary)] dark:text-[var(--text-primary)]">
                                <span>Kartu SRS</span>
                                <ContextualHelp title="Cara kerja SRS">
                                    Jawab “Ingat” atau “Belum ingat” setelah kartu ditampilkan. Jawabanmu menentukan kapan kartu itu muncul lagi.
                                </ContextualHelp>
                            </h3>
                        </div>
                        <p className="mt-2 text-sm text-[var(--text-secondary)] dark:text-[var(--text-muted)]">
                            {srsDueCount > 0 ? `${srsDueCount} kartu lokal sudah siap diulang.` : 'Belum ada kartu SRS yang jatuh tempo.'}
                        </p>
                        <Link
                            href="/practice?play=true&mode=srs"
                            className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-strong)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] dark:border-[var(--border-strong)] dark:text-[var(--text-primary)] dark:hover:bg-[var(--surface-overlay)]"
                        >
                            {srsDueCount > 0 ? 'Mulai review SRS' : 'Buka latihan'}
                        </Link>
                    </section>

                    <section aria-labelledby="suggestions-heading" className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-5 shadow-sm dark:border-[var(--border-strong)] dark:bg-[var(--surface-overlay)]">
                        <div className="mb-3 flex items-center gap-2">
                            <AlertTriangle aria-hidden="true" className="h-4 w-4 text-[var(--warning)] dark:text-[var(--warning)]" />
                            <h3 id="suggestions-heading" className="font-bold text-[var(--text-primary)] dark:text-[var(--text-primary)]">Materi untuk ditinjau</h3>
                        </div>
                        <p className="mb-4 text-xs text-[var(--text-secondary)] dark:text-[var(--text-muted)]">
                            {totalMistakes} jawaban salah dan {bookmarks.length} bookmark dipakai sebagai petunjuk prioritas.
                        </p>
                        {loading ? (
                            <p className="text-sm text-[var(--text-muted)] dark:text-[var(--text-muted)]">Memuat rekomendasi...</p>
                        ) : suggestions.length > 0 ? (
                            <ul className="divide-y divide-[var(--border-subtle)] dark:divide-[var(--border-subtle)]">
                                {suggestions.map((suggestion) => (
                                    <li key={suggestion.key} className="flex items-center gap-3 py-3">
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-semibold text-[var(--text-primary)] dark:text-[var(--text-primary)]">{suggestion.title}</p>
                                            <p className="mt-0.5 text-xs text-[var(--text-secondary)] dark:text-[var(--text-muted)]">
                                                {suggestion.reasons.join(' · ')}
                                                {suggestion.mistakeCount > 0 ? ` · ${suggestion.mistakeCount}×` : ''}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => openSuggestion(suggestion)}
                                            disabled={openingKey === suggestion.key}
                                            className="min-h-11 shrink-0 rounded-[var(--radius-md)] border border-[var(--border-strong)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] disabled:opacity-50 dark:border-[var(--border-strong)] dark:text-[var(--text-primary)] dark:hover:bg-[var(--surface-overlay)]"
                                        >
                                            {openingKey === suggestion.key ? 'Memuat…' : 'Buka'}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <div className="rounded-[var(--radius-md)] bg-[var(--surface-raised)] p-4 text-sm text-[var(--text-secondary)] dark:bg-[var(--surface-overlay)] dark:text-[var(--text-muted)]">
                                Belum ada kesalahan atau bookmark untuk dijadikan prioritas.
                            </div>
                        )}
                        <div className="mt-4 flex flex-wrap gap-3 text-sm font-semibold">
                            <Link href="/dashboard/mistakes" className="inline-flex min-h-11 items-center gap-2 text-[var(--accent)] hover:underline dark:text-[var(--accent)]">
                                <AlertTriangle aria-hidden="true" className="h-4 w-4" /> Daftar kesalahan
                            </Link>
                            <Link href="/dashboard/bookmarks" className="inline-flex min-h-11 items-center gap-2 text-[var(--accent)] hover:underline dark:text-[var(--accent)]">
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
