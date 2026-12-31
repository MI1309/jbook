'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useTheme } from '@/context/ThemeContext';
import { useFurigana } from '@/context/FuriganaContext';
import { getDueSRSItems, recordSRSRating, previewNextIntervals, getSRSStats, seedSRSFromAnalytics } from '@/lib/srs';
import KanjiStrokeViewer from '@/components/kanji/KanjiStrokeViewer';
import { CircleCheck, PenLine, Volume2 } from 'lucide-react';

export default function SRSReviewer({ onBack, filterType = 'all', filterLevel = null }) {
    const { theme } = useTheme();
    const { showFurigana } = useFurigana();

    const [deck, setDeck] = useState([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isFlipped, setIsFlipped] = useState(false);
    const [loading, setLoading] = useState(true);
    const [sessionResults, setSessionResults] = useState([]);
    const [finished, setFinished] = useState(false);
    const [kanjiSvg, setKanjiSvg] = useState(null);
    const [showStrokeViewer, setShowStrokeViewer] = useState(false);

    // Load due items
    useEffect(() => {
        // Try to seed if deck is completely empty
        seedSRSFromAnalytics();

        const dueItems = getDueSRSItems(filterType, filterLevel);
        setDeck(dueItems);
        setLoading(false);
    }, [filterType, filterLevel]);

    const currentCard = deck[currentIndex] || null;

    // Fetch KanjiVG SVG for kanji cards
    useEffect(() => {
        if (!currentCard || currentCard.type !== 'kanji' || !currentCard.character) {
            setKanjiSvg(null);
            setShowStrokeViewer(false);
            return;
        }

        const char = currentCard.character;
        const hex = char.codePointAt(0).toString(16).padStart(5, '0');
        const url = `https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji/${hex}.svg`;

        fetch(url)
            .then(res => (res.ok ? res.text() : null))
            .then(svg => setKanjiSvg(svg))
            .catch(() => setKanjiSvg(null));
    }, [currentCard]);

    // Audio TTS playback
    const playAudio = useCallback(() => {
        if (!currentCard) return;
        const textToSpeak = currentCard.reading || currentCard.character || '';
        if (!textToSpeak) return;

        if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(textToSpeak);
            utterance.lang = 'ja-JP';
            utterance.rate = 0.9;
            window.speechSynthesis.speak(utterance);
        }
    }, [currentCard]);

    const handleRating = useCallback((grade) => {
        if (!currentCard || !isFlipped) return;

        const updated = recordSRSRating(currentCard, grade);
        const ratingRecord = {
            card: currentCard,
            grade,
            newInterval: updated?.interval || 1,
        };

        const nextResults = [...sessionResults, ratingRecord];
        setSessionResults(nextResults);

        if (currentIndex < deck.length - 1) {
            setIsFlipped(false);
            setShowStrokeViewer(false);
            setCurrentIndex(prev => prev + 1);
        } else {
            setFinished(true);
        }
    }, [currentCard, isFlipped, currentIndex, deck.length, sessionResults]);

    // Keyboard navigation (Space to flip, 1-4 for grades)
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (finished || loading || !currentCard) return;

            if (e.code === 'Space') {
                e.preventDefault();
                setIsFlipped(prev => !prev);
            } else if (isFlipped) {
                if (e.key === '1') handleRating(1);
                else if (e.key === '2' || e.key === '3') handleRating(3);
                else if (e.key === '4') handleRating(4);
                else if (e.key === '5') handleRating(5);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [finished, loading, currentCard, isFlipped, handleRating]);

    const isDark = theme === 'dark';
    const cardBg = isDark ? 'bg-[#0f0f13] border-[#22222a]' : 'bg-white border-gray-200';
    const textColor = isDark ? 'text-white' : 'text-gray-900';
    const subTextColor = isDark ? 'text-gray-400' : 'text-gray-500';

    if (loading) {
        return (
            <div className="practice-state-panel py-24 text-center">
                <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                <p className={`text-sm font-bold ${subTextColor}`}>Menyiapkan jadwal review SRS...</p>
            </div>
        );
    }

    if (deck.length === 0) {
        return (
            <div className={`practice-state-panel max-w-xl mx-auto my-12 p-8 rounded-3xl border text-center shadow-lg ${cardBg}`}>
                <div className="w-16 h-16 rounded-2xl bg-[var(--success-surface)] text-[var(--success)] flex items-center justify-center mx-auto mb-4">
                    <CircleCheck aria-hidden="true" size={30} />
                </div>
                <h2 className={`text-2xl font-black mb-2 ${textColor}`}>Tidak Ada Review Hari Ini!</h2>
                <p className={`text-sm leading-relaxed mb-6 ${subTextColor}`}>
                    Luar biasa! Semua kartu Kanji & Kotoba yang terjadwal sudah kamu selesaikan. Teruslah berlatih latihan umum atau tambah kartu baru.
                </p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                    <button
                        onClick={onBack}
                        className="practice-primary-action px-6 py-3 rounded-xl font-bold text-sm transition"
                    >
                        Kembali ke Menu Latihan
                    </button>
                    <Link
                        href="/kanji"
                        className={`px-6 py-3 rounded-xl border font-bold text-sm transition hover:border-blue-500 ${isDark ? 'border-gray-800 text-gray-300' : 'border-gray-200 text-gray-700'}`}
                    >
                        Jelajahi Kanji Baru
                    </Link>
                </div>
            </div>
        );
    }

    if (finished) {
        const total = sessionResults.length;
        const rememberedCount = sessionResults.filter(r => r.grade >= 3).length;
        const retentionRate = Math.round((rememberedCount / (total || 1)) * 100);

        return (
            <div className={`practice-state-panel practice-summary-panel max-w-xl mx-auto my-8 p-8 rounded-3xl border text-center shadow-2xl ${cardBg}`}>
                <div className="w-16 h-16 rounded-2xl bg-blue-600/10 text-blue-500 flex items-center justify-center mx-auto mb-4 text-3xl font-japanese font-black">
                    完
                </div>
                <h2 className={`text-2xl font-black mb-1 ${textColor}`}>Sesi Review SRS Selesai!</h2>
                <p className={`text-xs uppercase tracking-widest font-black text-blue-500 mb-6`}>Algoritma Anki SM-2 Terupdate</p>

                {/* Score & Retention Metrics */}
                <div className="grid grid-cols-3 gap-3 mb-6">
                    <div className={`p-4 rounded-2xl border ${isDark ? 'bg-black/30 border-gray-800' : 'bg-gray-50 border-gray-100'}`}>
                        <div className="text-2xl font-black text-blue-500">{total}</div>
                        <div className={`text-[10px] font-bold uppercase tracking-wider ${subTextColor}`}>Kartu Di-review</div>
                    </div>
                    <div className={`p-4 rounded-2xl border ${isDark ? 'bg-black/30 border-gray-800' : 'bg-gray-50 border-gray-100'}`}>
                        <div className={`text-2xl font-black ${retentionRate >= 80 ? 'text-emerald-500' : 'text-amber-500'}`}>
                            {retentionRate}%
                        </div>
                        <div className={`text-[10px] font-bold uppercase tracking-wider ${subTextColor}`}>Tingkat Retensi</div>
                    </div>
                    <div className={`p-4 rounded-2xl border ${isDark ? 'bg-black/30 border-gray-800' : 'bg-gray-50 border-gray-100'}`}>
                        <div className="text-2xl font-black text-emerald-500">{rememberedCount}</div>
                        <div className={`text-[10px] font-bold uppercase tracking-wider ${subTextColor}`}>Diingat</div>
                    </div>
                </div>

                {/* Summary Table */}
                <div className="space-y-2 mb-8 max-h-60 overflow-y-auto text-left pr-1">
                    {sessionResults.map((item, idx) => (
                        <div
                            key={idx}
                            className={`flex items-center justify-between p-3 rounded-xl border text-xs ${isDark ? 'bg-black/20 border-gray-800' : 'bg-gray-50 border-gray-100'}`}
                        >
                            <div className="flex items-center gap-3">
                                <span className="font-japanese text-base font-black text-blue-500 min-w-8">
                                    {item.card.character}
                                </span>
                                <div>
                                    <div className={`font-bold ${textColor}`}>{item.card.reading || item.card.character}</div>
                                    <div className={`text-[11px] truncate max-w-44 ${subTextColor}`}>{item.card.meaning}</div>
                                </div>
                            </div>
                            <div className="text-right">
                                <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                                    item.grade >= 4 ? 'bg-emerald-500/20 text-emerald-400' :
                                    item.grade === 3 ? 'bg-amber-500/20 text-amber-400' :
                                    'bg-red-500/20 text-red-400'
                                }`}>
                                    Next: {item.newInterval} hari
                                </span>
                            </div>
                        </div>
                    ))}
                </div>

                <button
                    onClick={onBack}
                    className="practice-primary-action w-full py-3.5 rounded-xl font-bold text-sm transition"
                >
                    Selesai & Kembali
                </button>
            </div>
        );
    }

    const intervals = previewNextIntervals(currentCard);

    return (
        <div className="practice-session-shell practice-srs-shell max-w-xl mx-auto my-4 px-4">
            {/* Header info */}
            <div className="flex items-center justify-between mb-4">
                <button
                    onClick={onBack}
                    className={`inline-flex items-center gap-1.5 text-xs font-bold transition hover:text-blue-500 ${subTextColor}`}
                >
                    &larr; Keluar Review
                </button>
                <div className="flex items-center gap-2">
                    <span className="text-[11px] font-black uppercase tracking-widest text-blue-500">
                        SRS SM-2
                    </span>
                    <span className={`text-xs font-bold ${subTextColor}`}>
                        {currentIndex + 1} / {deck.length}
                    </span>
                </div>
            </div>

            {/* Progress bar */}
            <div className="practice-progress-track w-full h-1.5 bg-gray-200 dark:bg-gray-800 rounded-full overflow-hidden mb-6">
                <div
                    className="practice-progress-fill h-full bg-blue-500 transition-all duration-300"
                    style={{ width: `${((currentIndex + 1) / deck.length) * 100}%` }}
                />
            </div>

            {/* Flashcard container */}
            <div
                onClick={() => !isFlipped && setIsFlipped(true)}
                className={`practice-question-panel practice-srs-card relative rounded-3xl border-2 p-8 min-h-[340px] flex flex-col justify-between transition-all duration-300 cursor-pointer shadow-xl ${cardBg} ${
                    !isFlipped ? 'hover:border-blue-500/50' : ''
                }`}
            >
                {/* Badges row */}
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/10 text-blue-500 border border-blue-500/20">
                            {currentCard.type === 'kanji' ? 'Kanji' : 'Kotoba'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/10 text-amber-500 border border-amber-500/20">
                            JLPT N{currentCard.level || 5}
                        </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                playAudio();
                            }}
                            className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-blue-500 transition"
                            title="Dengarkan pelafalan"
                        >
                            <Volume2 aria-hidden="true" size={18} />
                        </button>
                        {kanjiSvg && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setShowStrokeViewer(!showStrokeViewer);
                                }}
                                className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-blue-500 transition text-xs font-bold"
                                title="Lihat urutan goresan"
                            >
                                <PenLine aria-hidden="true" size={16} />
                            </button>
                        )}
                    </div>
                </div>

                {/* Main Card Content */}
                <div className="flex-1 flex flex-col items-center justify-center text-center py-4">
                    {showStrokeViewer && kanjiSvg ? (
                        <div className="mb-4">
                            <KanjiStrokeViewer svgContent={kanjiSvg} size={140} isAnimating={true} />
                        </div>
                    ) : (
                        <h1 className="font-japanese text-6xl sm:text-7xl font-black tracking-wider my-2 text-foreground">
                            {currentCard.character}
                        </h1>
                    )}

                    {/* Answer Reveal Section */}
                    {isFlipped ? (
                        <div className="mt-4 pt-4 border-t border-dashed border-[var(--border-color)] w-full animate-in fade-in slide-in-from-bottom-2 duration-200">
                            {/* Reading (Furigana / Kana) */}
                            {currentCard.reading && showFurigana && (
                                <p className="font-japanese text-xl sm:text-2xl font-bold text-accent-blue mb-1">
                                    {currentCard.reading}
                                </p>
                            )}
                            {/* Meaning */}
                            <p className="text-base sm:text-lg font-bold text-foreground">
                                {currentCard.meaning}
                            </p>
                        </div>
                    ) : (
                        <p className={`mt-6 text-xs font-bold tracking-wide uppercase ${subTextColor}`}>
                            Ketuk kartu atau tekan [Spasi] untuk melihat jawaban
                        </p>
                    )}
                </div>

                {/* Flip button if not yet flipped */}
                {!isFlipped && (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            setIsFlipped(true);
                        }}
                        className="practice-primary-action w-full mt-4 py-3 rounded-2xl font-bold text-sm transition"
                    >
                        Tampilkan Jawaban (Spasi)
                    </button>
                )}
            </div>

            {/* SRS SM-2 Action Buttons (Revealed when flipped) */}
            {isFlipped && (
                <div className="mt-4 animate-in fade-in duration-200">
                    <p className={`text-[11px] font-bold text-center mb-2 uppercase tracking-wider ${subTextColor}`}>
                        Seberapa baik kamu mengingat kata ini?
                    </p>
                    <div className="practice-rating-grid grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {/* 1: Lupa */}
                        <button
                            type="button"
                            onClick={() => handleRating(1)}
                            className="practice-rating-button flex flex-col items-center justify-center p-2.5 rounded-2xl border-2 border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-500 transition group"
                        >
                            <span className="text-xs font-black">Lupa (1)</span>
                            <span className="text-[10px] opacity-80 mt-0.5">{intervals[1].intervalText}</span>
                        </button>

                        {/* 3: Sulit */}
                        <button
                            type="button"
                            onClick={() => handleRating(3)}
                            className="practice-rating-button flex flex-col items-center justify-center p-2.5 rounded-2xl border-2 border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 transition group"
                        >
                            <span className="text-xs font-black">Sulit (2)</span>
                            <span className="text-[10px] opacity-80 mt-0.5">{intervals[3].intervalText}</span>
                        </button>

                        {/* 4: Ingat */}
                        <button
                            type="button"
                            onClick={() => handleRating(4)}
                            className="practice-rating-button flex flex-col items-center justify-center p-2.5 rounded-2xl border-2 border-blue-500/40 bg-blue-500/10 hover:bg-blue-500/20 text-blue-500 transition group"
                        >
                            <span className="text-xs font-black">Ingat (3)</span>
                            <span className="text-[10px] opacity-80 mt-0.5">{intervals[4].intervalText}</span>
                        </button>

                        {/* 5: Mudah */}
                        <button
                            type="button"
                            onClick={() => handleRating(5)}
                            className="practice-rating-button flex flex-col items-center justify-center p-2.5 rounded-2xl border-2 border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 transition group"
                        >
                            <span className="text-xs font-black">Mudah (4)</span>
                            <span className="text-[10px] opacity-80 mt-0.5">{intervals[5].intervalText}</span>
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
