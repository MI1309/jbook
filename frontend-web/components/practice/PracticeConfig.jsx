'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTheme } from '@/context/ThemeContext';
import { getBunpoLevelVisibility, getKanjiLevelVisibility, getVocabLevelVisibility } from '@/lib/api';
import { getSRSStats, seedSRSFromAnalytics } from '@/lib/srs';
import AppMessage from '@/components/common/AppMessage';
import { AlignLeft, BookOpen, Brain, Clock3, Headphones, Languages, Link2, ListChecks, LockKeyhole } from 'lucide-react';

export default function PracticeConfig() {
    const { theme, mounted } = useTheme();
    const router = useRouter();
    const searchParams = useSearchParams();
    const urlType = searchParams ? searchParams.get('type') : null;
    const urlMode = searchParams ? searchParams.get('mode') : null;
    const urlLimit = searchParams ? searchParams.get('limit') : null;
    const urlTimer = searchParams ? searchParams.get('timer') : null;

    const [limit, setLimit] = useState(() => (urlLimit ? parseInt(urlLimit) || 10 : 10));
    const [timer, setTimer] = useState(() => (urlTimer ? parseInt(urlTimer) || 5 : 5));
    const [isUnlimitedTime, setIsUnlimitedTime] = useState(false);
    
    // JLPT states
    const [mode, setMode] = useState(() => (urlMode || 'choice'));
    const [selectedTypes, setSelectedTypes] = useState(() => {
        if (urlType) {
            const parsed = urlType.split(',').map(t => t.trim().toLowerCase()).filter(Boolean);
            if (parsed.length > 0) return parsed;
        }
        return ['kanji'];
    });
    const [selectedLevels, setSelectedLevels] = useState([]); // Default semua level
    const [selectionWarning, setSelectionWarning] = useState(false);
    const [srsStats, setSrsStats] = useState(null);

    const [kanjiEnabledLevels, setKanjiEnabledLevels] = useState([4, 5]);
    const [vocabEnabledLevels, setVocabEnabledLevels] = useState([1, 2, 3, 4, 5]);
    const [bunpoEnabledLevels, setBunpoEnabledLevels] = useState([1, 2, 3, 4, 5]);
    const jlptLevels = [
        { id: '5', label: 'N5' },
        { id: '4', label: 'N4' },
        { id: '3', label: 'N3' },
        { id: '2', label: 'N2' },
        { id: '1', label: 'N1' },
    ];
    const kanjiAvailable = kanjiEnabledLevels.length > 0;
    const vocabAvailable = vocabEnabledLevels.length > 0;
    const bunpoAvailable = bunpoEnabledLevels.length > 0;
    const unrestrictedOnly = selectedTypes.length > 0 && selectedTypes.every(type => ['particle', 'kana'].includes(type));

    const isLevelEnabledForSelection = (levelId, types = selectedTypes, enabled = {
        kanji: kanjiEnabledLevels,
        vocab: vocabEnabledLevels,
        bunpo: bunpoEnabledLevels,
    }) => {
        const level = Number(levelId);
        const hasUnrestrictedType = types.some(t => ['particle', 'kana'].includes(t));
        if (hasUnrestrictedType) return true;

        const allowedLevels = [];
        if (types.includes('kanji')) allowedLevels.push(...enabled.kanji);
        if (types.includes('vocab')) allowedLevels.push(...enabled.vocab);
        if (types.includes('grammar')) allowedLevels.push(...enabled.bunpo);
        return allowedLevels.length === 0 || allowedLevels.includes(level);
    };

    const syncVisibility = () => {
        return Promise.all([getKanjiLevelVisibility(), getVocabLevelVisibility(), getBunpoLevelVisibility()]).then(([kanjiData, vocabData, bunpoData]) => {
            const kanjiEnabled = (kanjiData.enabled_levels || [4, 5]).map(Number);
            const vocabEnabled = (vocabData.enabled_levels || [1, 2, 3, 4, 5]).map(Number);
            const bunpoEnabled = (bunpoData.enabled_levels || [1, 2, 3, 4, 5]).map(Number);
            setKanjiEnabledLevels(kanjiEnabled);
            setVocabEnabledLevels(vocabEnabled);
            setBunpoEnabledLevels(bunpoEnabled);

            setSelectedTypes(current => {
                const next = current.filter(type =>
                    (type !== 'kanji' || kanjiEnabled.length > 0) &&
                    (type !== 'vocab' || vocabEnabled.length > 0) &&
                    (type !== 'grammar' || bunpoEnabled.length > 0)
                );
                if (current.length > 0 && next.length === 0) {
                    const fallbackType = ['kanji', 'vocab', 'grammar', 'particle', 'kana'].find(t =>
                        (t !== 'kanji' || kanjiEnabled.length > 0) &&
                        (t !== 'vocab' || vocabEnabled.length > 0) &&
                        (t !== 'grammar' || bunpoEnabled.length > 0)
                    );
                    return [fallbackType || 'grammar'];
                }
                return next;
            });
            setSelectedLevels(current => current.filter(level => {
                const types = selectedTypes.filter(type =>
                    (type !== 'kanji' || kanjiEnabled.length > 0) &&
                    (type !== 'vocab' || vocabEnabled.length > 0) &&
                    (type !== 'grammar' || bunpoEnabled.length > 0)
                );
                const resolvedTypes = types.length > 0 ? types : ['grammar'];
                return isLevelEnabledForSelection(level, resolvedTypes, {
                    kanji: kanjiEnabled,
                    vocab: vocabEnabled,
                    bunpo: bunpoEnabled,
                });
            }));
        });
    };

    useEffect(() => {
        syncVisibility();

        seedSRSFromAnalytics();
        setSrsStats(getSRSStats());

        const handleVisibilityUpdated = () => {
            syncVisibility();
        };
        const handleSRSUpdated = () => {
            setSrsStats(getSRSStats());
        };

        window.addEventListener('jbook:visibility-updated', handleVisibilityUpdated);
        window.addEventListener('jbook:srs_updated', handleSRSUpdated);
        return () => {
            window.removeEventListener('jbook:visibility-updated', handleVisibilityUpdated);
            window.removeEventListener('jbook:srs_updated', handleSRSUpdated);
        };
    }, []);

    const types = [
        { id: 'kana', label: 'Kana', icon: Languages, sub: 'Hiragana & Katakana' },
        { id: 'kanji', label: 'Kanji', icon: BookOpen, sub: 'Onyomi & Kunyomi' },
        { id: 'vocab', label: 'Kotoba', icon: BookOpen, sub: 'Kosakata' },
        { id: 'grammar', label: 'Bunpo', icon: AlignLeft, sub: 'Tata Bahasa' },
        { id: 'particle', label: 'Partikel', icon: Link2, sub: 'は, が, を' },
    ];

    const toggleType = (id) => {
        if (id === 'particle') return;
        if (id === 'kanji' && !kanjiAvailable) return;
        if (id === 'vocab' && !vocabAvailable) return;
        if (id === 'grammar' && !bunpoAvailable) return;
        setSelectionWarning(false);
        setSelectedTypes(prev => {
            const next = prev.includes(id)
                ? prev.filter(t => t !== id)
                : [...prev, id];
            setSelectedLevels(current => current.filter(level => isLevelEnabledForSelection(level, next)));
            return next;
        });
    };

    const toggleLevel = (id) => {
        if (!isLevelEnabledForSelection(id)) return;
        setSelectedLevels(prev =>
            prev.includes(id) ? prev.filter(l => l !== id) : [...prev, id]
        );
    };

    const handleStart = () => {
        if (mode === 'srs') {
            router.push('/practice?play=true&mode=srs');
            return;
        }
        if (mode === 'mock-exam') {
            const targetLevel = selectedLevels.length > 0 ? selectedLevels[0] : 5;
            router.push(`/practice?play=true&mode=mock-exam&level=${targetLevel}`);
            return;
        }

        if (selectedTypes.length === 0) {
            setSelectionWarning(true);
            return;
        }

        setSelectionWarning(false);
        sessionStorage.removeItem('guest_practice_session');

        // Parse and validate inputs before starting
        const finalLimit = Math.max(1, parseInt(limit) || 10);
        const finalTimer = Math.max(1, parseInt(timer) || 5);

        const params = new URLSearchParams();
        params.append('limit', finalLimit);
        
        const activeTypes = selectedTypes.filter(type =>
            type !== 'particle' &&
            (type !== 'kanji' || kanjiAvailable) &&
            (type !== 'vocab' || vocabAvailable) &&
            (type !== 'grammar' || bunpoAvailable)
        );
        if (activeTypes.length === 0) {
            setSelectionWarning(true);
            return;
        }

        const unrestrictedOnly = activeTypes.length > 0 && activeTypes.every(type => ['particle', 'kana'].includes(type));
        const activeLevels = unrestrictedOnly
            ? []
            : selectedLevels.filter(level => isLevelEnabledForSelection(level, activeTypes));
        if (!unrestrictedOnly && selectedLevels.length > 0 && activeLevels.length === 0) return;
        params.append('type', activeTypes.join(','));
        const particlesOnly = activeTypes.length === 1 && activeTypes[0] === 'particle';
        if (!particlesOnly && activeLevels.length > 0) {
            params.append('level', activeLevels.join(','));
        }
        params.append('mode', mode);
        
        if (!isUnlimitedTime) params.append('timer', finalTimer);
        params.append('play', 'true');
        
        router.push(`?${params.toString()}`);
    };

    const textColor = !mounted ? 'text-gray-900' : (theme === 'dark' ? 'text-white' : 'text-gray-900');
    const subTextColor = !mounted ? 'text-gray-400' : (theme === 'dark' ? 'text-gray-500' : 'text-gray-400');
    const cardBg = !mounted ? 'bg-white' : (theme === 'dark' ? 'bg-[#0a0a0a]' : 'bg-white');
    const glassBg = !mounted ? 'bg-white/60' : (theme === 'dark' ? 'bg-[#0a0a0a]/60' : 'bg-white/60');
    const inputBg = !mounted ? 'bg-gray-50' : (theme === 'dark' ? 'bg-black/40' : 'bg-gray-50');
    const borderStyle = !mounted ? 'border-gray-100' : (theme === 'dark' ? 'border-white/5' : 'border-white/60');

    return (
        <div className={`practice-config-panel ${glassBg} backdrop-blur-2xl p-4 sm:p-6 md:p-10 rounded-2xl sm:rounded-[2.5rem] shadow-[0_8px_30px_rgb(0,0,0,0.12)] w-full max-w-7xl mx-auto border ${borderStyle} relative overflow-hidden transition-colors`}>
            <div className="practice-watermark absolute top-0 right-0 p-4 opacity-5 text-[8rem] sm:text-[12rem] font-serif select-none pointer-events-none text-blue-900 leading-none">
                学
            </div>

            <div className="relative z-10">
                <h2 className={`practice-config-title text-3xl sm:text-4xl md:text-5xl font-black mb-2 tracking-tight transition-colors ${textColor}`}>
                    Atur <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-sky-500">Latihanmu</span>
                </h2>
                <p className={`practice-config-description mb-6 sm:mb-10 text-sm sm:text-base md:text-lg transition-colors ${subTextColor}`}>Pilih materi, level, dan target waktu kuis hari ini.</p>

                {/* SRS Quick Banner */}
                <div className={`practice-srs-banner mb-6 sm:mb-8 p-5 rounded-3xl border-2 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-all ${
                    (srsStats?.dueCount || 0) > 0
                        ? 'bg-gradient-to-r from-amber-500/10 via-blue-500/10 to-transparent border-amber-500/40 shadow-lg shadow-amber-500/5'
                        : 'bg-black/5 dark:bg-white/5 border-[var(--border-color)]'
                }`}>
                    <div className="flex items-center gap-3.5">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-surface)] text-[var(--accent)]">
                            <Brain aria-hidden="true" size={21} />
                        </div>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="font-black text-sm text-foreground">Sistem Pengulangan Berjarak (Anki SM-2)</span>
                            </div>
                            <p className={`text-xs mt-0.5 ${subTextColor}`}>
                                {(srsStats?.dueCount || 0) > 0
                                    ? `Ada ${srsStats.dueCount} kartu Kanji dan Kotoba yang perlu di-review hari ini.`
                                    : 'Semua kartu terjadwal sudah kamu review hari ini. Hebat!'}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => router.push('/practice?play=true&mode=srs')}
                        className={`practice-primary-action px-5 py-2.5 rounded-xl text-xs transition-all flex items-center gap-2 shrink-0 ${
                            (srsStats?.dueCount || 0) > 0
                                ? 'bg-amber-500 hover:bg-amber-600 text-black shadow-lg shadow-amber-500/25 font-black'
                                : 'bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-md'
                        }`}
                    >
                        <span>{(srsStats?.dueCount || 0) > 0 ? `Review Sekarang (${srsStats.dueCount} Kartu)` : 'Buka Flashcard SRS'}</span>
                    </button>
                </div>

                <div className="space-y-6 sm:space-y-10">
                    {/* JLPT Specific Fields */}
                            {/* Materi Selection */}
                            <div>
                                <label className={`practice-section-label block text-xs sm:text-sm font-black uppercase tracking-widest mb-3 sm:mb-4 transition-colors ${subTextColor}`}>
                                    Materi Latihan
                                </label>
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-4">
                                    {types.map(t => {
                                        const temporarilyDisabled = t.id === 'particle';
                                        const featureDisabled = temporarilyDisabled || (t.id === 'kanji' && !kanjiAvailable) || (t.id === 'vocab' && !vocabAvailable) || (t.id === 'grammar' && !bunpoAvailable);
                                        const kakitoriDisabled = mode === 'kakitori' && (!['vocab'].includes(t.id) || !vocabAvailable);
                                        const typeDisabled = kakitoriDisabled || featureDisabled;
                                        const isSelected = selectedTypes.includes(t.id) && !typeDisabled;
                                        const disabledTitle = (t.id === 'kanji' && !kanjiAvailable)
                                            ? 'Kanji dinonaktifkan oleh admin'
                                            : (t.id === 'vocab' && !vocabAvailable)
                                                ? 'Kotoba dinonaktifkan oleh admin'
                                                : (t.id === 'grammar' && !bunpoAvailable)
                                                    ? 'Semua level Bunpo dinonaktifkan oleh admin'
                                                    : temporarilyDisabled
                                                        ? 'Latihan Partikel dinonaktifkan sementara'
                                                : kakitoriDisabled
                                                    ? 'Tidak tersedia untuk mode Kakitori'
                                                    : '';
                                        return (
                                            <button
                                                key={t.id}
                                                onClick={() => !typeDisabled && toggleType(t.id)}
                                                disabled={typeDisabled}
                                                title={disabledTitle}
                                                aria-pressed={isSelected}
                                                className={`practice-choice-card flex flex-col items-center justify-center p-3.5 sm:p-4 rounded-2xl border-2 transition-all duration-300 ${
                                                    typeDisabled
                                                        ? `${cardBg} ${borderStyle} opacity-35 cursor-not-allowed grayscale`
                                                        : isSelected
                                                            ? 'bg-gradient-to-br from-blue-50 to-sky-50 dark:from-blue-950/30 dark:to-sky-950/10 border-blue-500 shadow-lg shadow-blue-500/20 transform hover:scale-[1.03] cursor-pointer'
                                                            : `${cardBg} ${borderStyle} hover:border-blue-300 dark:hover:border-blue-800 hover:shadow-md transform hover:scale-[1.03] cursor-pointer`
                                                }`}
                                            >
                                                {typeDisabled ? (
                                                    <LockKeyhole aria-hidden="true" className="mb-1 h-6 w-6 sm:h-7 sm:w-7" />
                                                ) : (
                                                    <t.icon aria-hidden="true" className="mb-1 h-6 w-6 sm:h-7 sm:w-7" />
                                                )}
                                                <span className={`font-bold text-xs sm:text-sm transition-colors ${
                                                    typeDisabled ? subTextColor : isSelected ? 'text-blue-700 dark:text-blue-400' : textColor
                                                }`}>
                                                    {t.label}
                                                </span>
                                                <span className={`text-[9px] sm:text-[10px] mt-0.5 uppercase font-medium transition-colors ${subTextColor} text-center`}>
                                                    {temporarilyDisabled ? 'Dinonaktifkan sementara' : featureDisabled ? 'Dinonaktifkan' : kakitoriDisabled ? 'Tidak tersedia' : t.sub}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Mode Latihan Selection */}
                            <div>
                                <label className={`practice-section-label block text-sm font-black uppercase tracking-widest mb-4 transition-colors ${subTextColor}`}>
                                    Mode Latihan
                                </label>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <button
                                        onClick={() => setMode('choice')}
                                        aria-pressed={mode === 'choice'}
                                        className={`practice-choice-card flex items-center gap-4 p-4 rounded-2xl border-2 transition-all duration-300 transform hover:scale-[1.01] ${
                                            mode === 'choice'
                                                ? 'bg-gradient-to-br from-blue-50 to-sky-50 dark:from-blue-950/30 dark:to-sky-950/10 border-blue-500 shadow-lg shadow-blue-500/20'
                                                : `${cardBg} ${borderStyle} hover:border-blue-300 dark:hover:border-blue-800 hover:shadow-md`
                                        }`}
                                    >
                                        <ListChecks aria-hidden="true" className="h-6 w-6 shrink-0" />
                                        <div className="text-left">
                                            <span className={`block font-bold transition-colors ${mode === 'choice' ? 'text-blue-700 dark:text-blue-400' : textColor}`}>
                                                Pilihan Ganda
                                            </span>
                                            <span className={`text-[10px] uppercase font-medium transition-colors ${subTextColor}`}>Pilih satu dari empat jawaban</span>
                                        </div>
                                    </button>

                                    <button
                                        onClick={() => {
                                            if (!vocabAvailable) return;
                                            setMode('kakitori');
                                            const kakitoriAllowed = ['vocab'];
                                            const filtered = selectedTypes.filter(t => kakitoriAllowed.includes(t));
                                            setSelectedTypes(filtered.length > 0 ? filtered : ['vocab']);
                                        }}
                                        disabled={!vocabAvailable}
                                        title={!vocabAvailable ? 'Kotoba dinonaktifkan oleh admin' : ''}
                                        aria-pressed={mode === 'kakitori'}
                                        className={`practice-choice-card flex items-center gap-4 p-4 rounded-2xl border-2 transition-all duration-300 transform hover:scale-[1.01] ${
                                            !vocabAvailable
                                                ? `${cardBg} ${borderStyle} opacity-35 cursor-not-allowed grayscale`
                                                : mode === 'kakitori'
                                                    ? 'bg-gradient-to-br from-blue-50 to-sky-50 dark:from-blue-950/30 dark:to-sky-950/10 border-blue-500 shadow-lg shadow-blue-500/20 cursor-pointer'
                                                    : `${cardBg} ${borderStyle} hover:border-blue-300 dark:hover:border-blue-800 hover:shadow-md cursor-pointer`
                                        }`}
                                    >
                                        {!vocabAvailable ? (
                                            <LockKeyhole aria-hidden="true" className="h-6 w-6 shrink-0" />
                                        ) : (
                                            <Headphones aria-hidden="true" className="h-6 w-6 shrink-0" />
                                        )}
                                        <div className="text-left">
                                            <span className={`block font-bold transition-colors ${!vocabAvailable ? subTextColor : mode === 'kakitori' ? 'text-blue-700 dark:text-blue-400' : textColor}`}>
                                                Kakitori (Dikte / Tulis Suara)
                                            </span>
                                            <span className={`text-[10px] uppercase font-medium transition-colors ${subTextColor}`}>
                                                {!vocabAvailable ? 'Dinonaktifkan oleh admin' : 'Dengar audio & tulis dalam Kana'}
                                            </span>
                                        </div>
                                    </button>

                                    <button
                                        onClick={() => setMode('srs')}
                                        aria-pressed={mode === 'srs'}
                                        className={`practice-choice-card flex items-center gap-4 p-4 rounded-2xl border-2 transition-all duration-300 transform hover:scale-[1.01] cursor-pointer ${
                                            mode === 'srs'
                                                ? 'bg-gradient-to-br from-blue-50 to-sky-50 dark:from-blue-950/30 dark:to-sky-950/10 border-blue-500 shadow-lg shadow-blue-500/20'
                                                : `${cardBg} ${borderStyle} hover:border-blue-300 dark:hover:border-blue-800 hover:shadow-md`
                                        }`}
                                    >
                                        <Brain aria-hidden="true" className="h-6 w-6 shrink-0" />
                                        <div className="text-left">
                                            <span className={`block font-bold transition-colors ${mode === 'srs' ? 'text-blue-700 dark:text-blue-400' : textColor}`}>
                                                Review SRS (Anki SM-2)
                                            </span>
                                            <span className={`text-[10px] uppercase font-medium transition-colors ${subTextColor}`}>
                                                Pengulangan berjarak otomatis (1 hr, 3 hr, 1 mgg)
                                            </span>
                                        </div>
                                    </button>

                                    <button
                                        onClick={() => setMode('mock-exam')}
                                        aria-pressed={mode === 'mock-exam'}
                                        className={`practice-choice-card flex items-center gap-4 p-4 rounded-2xl border-2 transition-all duration-300 transform hover:scale-[1.01] cursor-pointer ${
                                            mode === 'mock-exam'
                                                ? 'bg-gradient-to-br from-blue-50 to-sky-50 dark:from-blue-950/30 dark:to-sky-950/10 border-blue-500 shadow-lg shadow-blue-500/20'
                                                : `${cardBg} ${borderStyle} hover:border-blue-300 dark:hover:border-blue-800 hover:shadow-md`
                                        }`}
                                    >
                                        <Clock3 aria-hidden="true" className="h-6 w-6 shrink-0" />
                                        <div className="text-left">
                                            <span className={`block font-bold transition-colors ${mode === 'mock-exam' ? 'text-blue-700 dark:text-blue-400' : textColor}`}>
                                                Simulasi Ujian JLPT
                                            </span>
                                            <span className={`text-[10px] uppercase font-medium transition-colors ${subTextColor}`}>
                                                Format ujian resmi berwaktu & ambang kelulusan
                                            </span>
                                        </div>
                                    </button>
                                </div>
                            </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                        {/* JLPT Levels */}
                        {!unrestrictedOnly && (
                            <div>
                                <label className={`practice-section-label block text-sm font-black uppercase tracking-widest mb-4 transition-colors ${subTextColor}`}>
                                    JLPT Level
                                </label>
                                <div className="flex flex-wrap gap-3">
                                    {jlptLevels.map(l => {
                                        const levelDisabled = !isLevelEnabledForSelection(l.id);
                                        const isSelected = selectedLevels.includes(l.id) && !levelDisabled;
                                        return (
                                        <button
                                            key={l.id}
                                            onClick={() => toggleLevel(l.id)}
                                            disabled={levelDisabled}
                                            title={levelDisabled ? 'Level ini dinonaktifkan oleh admin' : ''}
                                            aria-pressed={isSelected}
                                            className={`practice-choice-card practice-level-choice w-12 h-12 rounded-xl border-2 font-black transition-all duration-300 ${
                                                levelDisabled
                                                    ? `${cardBg} ${borderStyle} ${subTextColor} opacity-35 cursor-not-allowed grayscale`
                                                    : isSelected
                                                        ? 'bg-gradient-to-br from-blue-600 to-sky-600 border-transparent text-white shadow-lg shadow-blue-500/30 scale-110 transform hover:scale-110'
                                                        : `${cardBg} ${borderStyle} ${subTextColor} hover:border-blue-300 dark:hover:border-blue-800 hover:text-blue-600 dark:hover:text-blue-400 transform hover:scale-110`
                                            }`}
                                        >
                                            {l.label}
                                        </button>
                                        );
                                    })}
                                    <button
                                        onClick={() => setSelectedLevels([])}
                                        aria-pressed={selectedLevels.length === 0}
                                        className={`practice-choice-card practice-level-choice px-4 h-12 rounded-xl border-2 font-bold transition-all duration-300 transform hover:scale-105 ${
                                            selectedLevels.length === 0
                                                ? 'bg-gradient-to-br from-gray-800 to-gray-900 border-transparent text-white shadow-lg shadow-gray-900/20'
                                                : `${cardBg} ${borderStyle} ${subTextColor} hover:bg-gray-50 dark:hover:bg-gray-900`
                                        }`}
                                    >
                                        Semua
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Limits and Time */}
                        <div className={`space-y-6 ${unrestrictedOnly ? 'col-span-2' : ''}`}>
                            <div className="grid grid-cols-1 items-start gap-5 sm:grid-cols-2 sm:gap-6">
                                <div className="min-w-0">
                                    <label className={`practice-section-label block text-sm font-black uppercase tracking-widest mb-2 transition-colors ${subTextColor}`}>
                                        Jumlah Soal
                                    </label>
                                    <div className="flex items-center gap-3">
                                        <input
                                            type="number"
                                            value={limit}
                                            onChange={(e) => setLimit(e.target.value)}
                                            placeholder="10"
                                            className={`practice-input h-12 w-full ${inputBg} border-2 ${borderStyle} rounded-xl px-4 font-bold transition-all outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 ${textColor}`}
                                        />
                                        <span className={`font-bold transition-colors ${subTextColor}`}>Soal</span>
                                    </div>
                                </div>
                                <div className="min-w-0">
                                    <label className={`practice-section-label block text-sm font-black uppercase tracking-widest mb-2 transition-colors ${subTextColor}`}>
                                        Waktu
                                    </label>
                                    <div className="flex flex-col gap-2">
                                        <div className={`flex items-center gap-3 transition-opacity ${isUnlimitedTime ? 'opacity-50 pointer-events-none grayscale' : ''}`}>
                                            <input
                                                type="number"
                                                value={timer}
                                                onChange={(e) => setTimer(e.target.value)}
                                                disabled={isUnlimitedTime}
                                                placeholder="5"
                                                className={`practice-input h-12 w-full ${inputBg} border-2 ${borderStyle} rounded-xl px-4 font-bold transition-all outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 ${textColor}`}
                                            />
                                            <span className={`font-bold transition-colors ${subTextColor}`}>Menit</span>
                                        </div>
                                        <label className="flex items-center gap-2 cursor-pointer mt-1 select-none">
                                            <input 
                                                type="checkbox" 
                                                checked={isUnlimitedTime} 
                                                onChange={() => setIsUnlimitedTime(!isUnlimitedTime)}
                                                className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500 border-gray-300 cursor-pointer"
                                            />
                                            <span className={`text-sm font-bold transition-colors hover:text-blue-600 ${subTextColor}`}>Tanpa Batas Waktu</span>
                                        </label>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {selectionWarning && (
                    <AppMessage variant="warning" className="mt-8">
                        Pilih minimal satu materi latihan sebelum memulai.
                    </AppMessage>
                )}

                <button
                    onClick={handleStart}
                    className="practice-primary-action w-full mt-6 relative overflow-hidden text-base sm:text-lg font-bold py-4 transition-all flex items-center justify-center gap-3"
                >
                    Mulai Latihan Sekarang
                </button>
            </div>
        </div>
    );
}
