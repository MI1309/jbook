'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { getMockExamQuestions, evaluateMockExamResults, JLPT_LEVEL_SPECS } from '@/lib/jlptMockExam';
import { AlertTriangle, BookOpen, CheckCircle2, ClipboardList, Flag, Headphones, Landmark, Lightbulb, Play, Square, Timer, XCircle, Zap } from 'lucide-react';

export default function MockExamRunner({ onBack, initialLevel = 5 }) {
    const { theme } = useTheme();
    const isDark = theme === 'dark';

    const [selectedLevel, setSelectedLevel] = useState(initialLevel);
    const [durationMode, setDurationMode] = useState('mini'); // 'mini' | 'standard'
    const [examStarted, setExamStarted] = useState(false);
    const [loading, setLoading] = useState(false);

    // Exam state
    const [spec, setSpec] = useState(null);
    const [questions, setQuestions] = useState([]);
    const [currentIdx, setCurrentIdx] = useState(0);
    const [userAnswers, setUserAnswers] = useState({}); // { [qId]: optionId }
    const [flaggedQuestions, setFlaggedQuestions] = useState({}); // { [qId]: boolean }
    const [timeLeftSeconds, setTimeLeftSeconds] = useState(0);
    const [totalDurationSeconds, setTotalDurationSeconds] = useState(0);
    const [examFinished, setExamFinished] = useState(false);
    const [results, setResults] = useState(null);
    const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
    const [showReviewExplanations, setShowReviewExplanations] = useState(false);
    const [audioPlayCounts, setAudioPlayCounts] = useState({}); // { [qId]: number }
    const [isSpeaking, setIsSpeaking] = useState(false);

    const timerRef = useRef(null);

    const stopChoukaiAudio = useCallback(() => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
        }
        setIsSpeaking(false);
    }, []);

    const playChoukaiAudio = useCallback((question) => {
        if (!question?.audioScript) return;
        const maxPlays = question.maxPlays || 2;
        const played = audioPlayCounts[question.id] || 0;
        if (played >= maxPlays || isSpeaking) return;

        if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(question.audioScript);
        utterance.lang = 'ja-JP';
        utterance.rate = 0.85;
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);

        setAudioPlayCounts((prev) => ({
            ...prev,
            [question.id]: (prev[question.id] || 0) + 1,
        }));
        setIsSpeaking(true);
        window.speechSynthesis.speak(utterance);
    }, [audioPlayCounts, isSpeaking]);

    // Memulai sesi ujian
    const startExam = async () => {
        setLoading(true);
        try {
            const data = await getMockExamQuestions(selectedLevel, durationMode);
            setSpec(data.spec);
            setQuestions(data.questions);
            const totalSecs = data.durationMinutes * 60;
            setTimeLeftSeconds(totalSecs);
            setTotalDurationSeconds(totalSecs);
            setCurrentIdx(0);
            setUserAnswers({});
            setFlaggedQuestions({});
            setAudioPlayCounts({});
            stopChoukaiAudio();
            setExamFinished(false);
            setResults(null);
            setExamStarted(true);
        } catch (e) {
            console.error('Failed to start mock exam:', e);
        } finally {
            setLoading(false);
        }
    };

    // Submit & Selesaikan ujian
    const finishExam = useCallback(() => {
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
        stopChoukaiAudio();
        setShowSubmitConfirm(false);
        const evalResult = evaluateMockExamResults(userAnswers, questions, spec || JLPT_LEVEL_SPECS[selectedLevel]);
        setResults(evalResult);
        setExamFinished(true);
    }, [userAnswers, questions, spec, selectedLevel, stopChoukaiAudio]);

    useEffect(() => {
        stopChoukaiAudio();
    }, [currentIdx, stopChoukaiAudio]);

    useEffect(() => {
        return () => stopChoukaiAudio();
    }, [stopChoukaiAudio]);

    // Timer Countdown
    useEffect(() => {
        if (!examStarted || examFinished) return;

        timerRef.current = setInterval(() => {
            setTimeLeftSeconds((prev) => {
                if (prev <= 1) {
                    clearInterval(timerRef.current);
                    finishExam();
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [examStarted, examFinished, finishExam]);

    // Keyboard navigation (1-4 for options, f for flag)
    useEffect(() => {
        if (!examStarted || examFinished) return;

        const handleKeyDown = (e) => {
            const currentQ = questions[currentIdx];
            if (!currentQ) return;

            if (['1', '2', '3', '4'].includes(e.key)) {
                const optIndex = parseInt(e.key, 10) - 1;
                if (currentQ.options && currentQ.options[optIndex]) {
                    setUserAnswers((prev) => ({
                        ...prev,
                        [currentQ.id]: currentQ.options[optIndex].id,
                    }));
                }
            } else if (e.key === 'f' || e.key === 'F') {
                setFlaggedQuestions((prev) => ({
                    ...prev,
                    [currentQ.id]: !prev[currentQ.id],
                }));
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [examStarted, examFinished, questions, currentIdx]);

    const formatTime = (secs) => {
        const m = Math.floor(secs / 60);
        const s = secs % 60;
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    const cardBg = isDark ? 'bg-[#0f0f13] border-[#22222a]' : 'bg-white border-gray-200';
    const textColor = isDark ? 'text-white' : 'text-gray-900';
    const subTextColor = isDark ? 'text-gray-400' : 'text-gray-500';

    // ──────────────────────────────────────────────
    // 1. TAMPILAN PRE-EXAM (SETUP LEVEL & FORMAT)
    // ──────────────────────────────────────────────
    if (!examStarted) {
        return (
            <div className="practice-exam-setup max-w-2xl mx-auto my-6 px-4">
                <button
                    onClick={onBack}
                    className={`inline-flex items-center gap-1.5 text-xs font-bold transition mb-4 hover:text-blue-500 ${subTextColor}`}
                >
                    &larr; Kembali ke Menu Latihan
                </button>

                <div className={`practice-mode-panel p-8 rounded-3xl border-2 shadow-2xl ${cardBg}`}>
                    <div className="flex items-center gap-3 mb-4">
                        <Timer aria-hidden="true" className="h-7 w-7 text-[var(--accent)]" />
                        <div>
                            <h2 className={`text-2xl font-black ${textColor}`}>Simulasi Ujian JLPT Berwaktu</h2>
                            <p className={`text-xs uppercase font-bold tracking-wider text-blue-500`}>
                                Mock Exam Resmi N5 – N1 (SM-2 & Standard JLPT)
                            </p>
                        </div>
                    </div>

                    <p className={`text-sm leading-relaxed mb-6 ${subTextColor}`}>
                        Uji kemampuan bahasa Jepangmu dengan batas waktu nyata, seksi berstandar (Moji-Goi, Bunpo, Dokkai, Choukai), dan sistem penilaian ambang kelulusan (Pass/Fail) resmi JLPT.
                    </p>

                    {/* Level Selector */}
                    <div className="mb-6">
                        <label className={`block text-xs font-black uppercase tracking-wider mb-3 ${subTextColor}`}>
                            Pilih Level JLPT
                        </label>
                        <div className="grid grid-cols-5 gap-2">
                            {[5, 4, 3, 2, 1].map((lvl) => (
                                <button
                                    key={lvl}
                                    type="button"
                                    onClick={() => setSelectedLevel(lvl)}
                                    aria-pressed={selectedLevel === lvl}
                                    className={`practice-choice-card py-3 rounded-2xl border-2 font-black text-sm transition-all ${
                                        selectedLevel === lvl
                                            ? 'bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-500/30 scale-105'
                                            : `border-[var(--border-color)] hover:border-blue-400 ${textColor}`
                                    }`}
                                >
                                    N{lvl}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Duration Mode */}
                    <div className="mb-8">
                        <label className={`block text-xs font-black uppercase tracking-wider mb-3 ${subTextColor}`}>
                            Format Simulasi
                        </label>
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => setDurationMode('mini')}
                                aria-pressed={durationMode === 'mini'}
                                className={`practice-choice-card p-4 rounded-2xl border-2 text-left transition-all ${
                                    durationMode === 'mini'
                                        ? 'border-blue-600 bg-blue-600/10'
                                        : 'border-[var(--border-color)] hover:border-blue-400'
                                }`}
                            >
                                <div className="mb-1 flex items-center gap-2 font-bold text-sm text-foreground">
                                    <Zap aria-hidden="true" className="h-4 w-4 text-[var(--accent)]" />
                                    Format Mini Mock
                                </div>
                                <div className={`text-xs ${subTextColor}`}>15-20 menit ringkas dengan proporsi soal berbobot</div>
                            </button>

                            <button
                                type="button"
                                onClick={() => setDurationMode('standard')}
                                aria-pressed={durationMode === 'standard'}
                                className={`practice-choice-card p-4 rounded-2xl border-2 text-left transition-all ${
                                    durationMode === 'standard'
                                        ? 'border-blue-600 bg-blue-600/10'
                                        : 'border-[var(--border-color)] hover:border-blue-400'
                                }`}
                            >
                                <div className="mb-1 flex items-center gap-2 font-bold text-sm text-foreground">
                                    <Landmark aria-hidden="true" className="h-4 w-4 text-[var(--accent)]" />
                                    Format Standar Penuh
                                </div>
                                <div className={`text-xs ${subTextColor}`}>Waktu resmi penuh (45 - 80 menit) seperti ujian nyata</div>
                            </button>
                        </div>
                    </div>

                    {/* Exam Specs Info Card */}
                    <div className={`practice-summary-panel p-4 rounded-2xl border mb-8 text-xs ${isDark ? 'bg-black/20 border-gray-800' : 'bg-gray-50 border-gray-100'}`}>
                        <div className="mb-2 flex items-center gap-2 font-bold text-blue-500">
                            <ClipboardList aria-hidden="true" className="h-4 w-4" />
                            Aturan Kelulusan
                        </div>
                        <ul className={`list-disc pl-4 space-y-1 ${subTextColor}`}>
                            <li>Total Nilai Maksimal: 180 Poin</li>
                            <li>Ambang Kelulusan Total: Min. {JLPT_LEVEL_SPECS[selectedLevel]?.passScore || 80} / 180</li>
                            <li>Ambang Minimal Seksi: Min. {JLPT_LEVEL_SPECS[selectedLevel]?.sectionMinScore || 19} di tiap seksi (Moji-Goi, Bunpo, Dokkai, Choukai)</li>
                            <li>Timer akan berjalan terus tanpa jeda selama simulasi berlangsung.</li>
                        </ul>
                    </div>

                    <button
                        type="button"
                        onClick={startExam}
                        disabled={loading}
                        className="practice-primary-action w-full py-4 rounded-2xl font-bold text-base transition flex items-center justify-center gap-2"
                    >
                        {loading ? 'Menyiapkan Soal...' : `Mulai Simulasi JLPT N${selectedLevel}`}
                    </button>
                </div>
            </div>
        );
    }

    // ──────────────────────────────────────────────
    // 2. TAMPILAN HASIL AKHIR (SCORECARD CERTIFICATE)
    // ──────────────────────────────────────────────
    if (examFinished && results) {
        const isPass = results.isPassed;

        return (
            <div className="practice-exam-results max-w-2xl mx-auto my-6 px-4">
                <div className={`practice-mode-panel p-8 rounded-3xl border-2 shadow-2xl relative overflow-hidden ${cardBg}`}>
                    {/* Background Stamp Watermark */}
                    <div className={`practice-watermark absolute top-6 right-6 font-japanese font-black text-7xl select-none opacity-10 pointer-events-none ${isPass ? 'text-emerald-500' : 'text-red-500'}`}>
                        {isPass ? '合格' : '不合格'}
                    </div>

                    {/* Result Header */}
                    <div className="text-center mb-6">
                        <span className={`inline-block px-4 py-1 rounded-full text-xs font-black uppercase tracking-widest mb-3 ${
                            isPass ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/30' : 'bg-red-500/10 text-red-500 border border-red-500/30'
                        }`}>
                            Hasil Simulasi Ujian JLPT
                        </span>
                        <h2 className={`text-4xl font-black mb-1 ${isPass ? 'text-emerald-500' : 'text-red-500'}`}>
                            {isPass ? 'LULUS / 合格' : 'TIDAK LULUS / 不合格'}
                        </h2>
                        <p className={`text-xs font-bold ${subTextColor}`}>
                            Tingkat JLPT N{selectedLevel} · Durasi Selesai: {formatTime(totalDurationSeconds - timeLeftSeconds)}
                        </p>
                    </div>

                    {/* Main Score Card */}
                    <div className={`p-6 rounded-2xl border-2 mb-6 text-center ${
                        isPass ? 'bg-emerald-500/5 border-emerald-500/30' : 'bg-red-500/5 border-red-500/30'
                    }`}>
                        <div className={`text-5xl font-black mb-1 ${isPass ? 'text-emerald-500' : 'text-red-500'}`}>
                            {results.totalScore} <span className="text-2xl font-bold opacity-60">/ {results.maxScore}</span>
                        </div>
                        <div className={`text-xs font-bold ${subTextColor}`}>
                            Ambang Kelulusan: {results.passThreshold} Poin (Akurasi: {results.accuracy}%)
                        </div>
                    </div>

                    {/* Section Breakdown Scores */}
                    <div className="space-y-3 mb-8">
                        <h3 className={`text-xs font-black uppercase tracking-wider ${subTextColor}`}>Rincian Skor Per Seksi:</h3>
                        {Object.keys(results.sectionStats).map((secKey) => {
                            const sec = results.sectionStats[secKey];
                            const isSecPassed = sec.scaledScore >= results.sectionMinScore;
                            return (
                                <div
                                    key={secKey}
                                    className={`p-3.5 rounded-xl border flex items-center justify-between text-xs ${
                                        isDark ? 'bg-black/20 border-gray-800' : 'bg-gray-50 border-gray-100'
                                    }`}
                                >
                                    <div>
                                        <div className={`font-bold ${textColor}`}>{sec.title}</div>
                                        <div className={`text-[11px] ${subTextColor}`}>
                                            Benar: {sec.correctQuestions} dari {sec.totalQuestions} soal
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className={`font-black text-sm ${isSecPassed ? 'text-emerald-500' : 'text-red-500'}`}>
                                            {sec.scaledScore} / {sec.maxWeight}
                                        </div>
                                        <div className={`text-[10px] font-bold ${isSecPassed ? 'text-emerald-500' : 'text-red-500'}`}>
                                            {isSecPassed ? 'Lolos (Min. 19)' : 'Gagal (Min. 19)'}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Actions */}
                    <div className="flex flex-col sm:flex-row gap-3">
                        <button
                            type="button"
                            onClick={() => setShowReviewExplanations(!showReviewExplanations)}
                            className="flex-1 py-3 rounded-xl border border-[var(--border-color)] hover:border-blue-500 font-bold text-xs transition text-foreground"
                        >
                            {showReviewExplanations ? 'Tutup Pembahasan' : 'Lihat Pembahasan Soal'}
                        </button>
                        <button
                            type="button"
                            onClick={() => setExamStarted(false)}
                            className="practice-primary-action flex-1 py-3 rounded-xl font-bold text-xs transition"
                        >
                            Coba Simulasi Lagi
                        </button>
                    </div>

                    {/* Explanations List */}
                    {showReviewExplanations && (
                        <div className="mt-6 pt-6 border-t border-[var(--border-color)] space-y-4">
                            <h4 className={`text-xs font-black uppercase tracking-wider ${subTextColor}`}>
                                Pembahasan Kunci Jawaban
                            </h4>
                            {questions.map((q, idx) => {
                                const userChoice = userAnswers[q.id];
                                const correctOpt = q.options.find((o) => o.is_correct);
                                const isUserCorrect = userChoice === correctOpt?.id;

                                return (
                                    <div
                                        key={q.id}
                                        className={`p-4 rounded-xl border text-xs ${
                                            isUserCorrect
                                                ? 'border-emerald-500/20 bg-emerald-500/5'
                                                : 'border-red-500/20 bg-red-500/5'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="font-bold text-blue-500">Soal #{idx + 1} ({q.sectionTitle})</span>
                                            <span className={`font-bold ${isUserCorrect ? 'text-emerald-500' : 'text-red-500'}`}>
                                                {isUserCorrect ? (
                                                    <span className="inline-flex items-center gap-1">
                                                        <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                                                        Benar
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1">
                                                        <XCircle aria-hidden="true" className="h-4 w-4" />
                                                        Salah
                                                    </span>
                                                )}
                                            </span>
                                        </div>
                                        {q.passage && (
                                            <p className="font-japanese bg-black/5 dark:bg-white/5 p-2 rounded mb-2 leading-relaxed">
                                                {q.passage}
                                            </p>
                                        )}
                                        {q.audioScript && (
                                            <p className="font-japanese bg-blue-500/5 border border-blue-500/20 p-2 rounded mb-2 leading-relaxed">
                                                <Headphones aria-hidden="true" className="mr-1 inline h-4 w-4" />
                                                Transkrip Audio: {q.audioScript}
                                            </p>
                                        )}
                                        <p className="font-japanese font-bold text-sm mb-2">{q.question}</p>
                                        <div className="grid grid-cols-2 gap-1 mb-2">
                                            {q.options.map((opt) => (
                                                <div
                                                    key={opt.id}
                                                    className={`p-1.5 rounded font-japanese ${
                                                        opt.is_correct
                                                            ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 font-bold'
                                                            : userChoice === opt.id
                                                            ? 'bg-red-500/20 text-red-500 line-through'
                                                            : 'opacity-60'
                                                    }`}
                                                >
                                                    {opt.text}
                                                </div>
                                            ))}
                                        </div>
                                        {q.explanation && (
                                            <p className={`italic ${subTextColor}`}>
                                                <Lightbulb aria-hidden="true" className="mr-1 inline h-4 w-4" />
                                                {q.explanation}
                                            </p>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        );
    }

    // ──────────────────────────────────────────────
    // 3. TAMPILAN RUANG UJIAN BERJALAN (LIVE RUNNER)
    // ──────────────────────────────────────────────
    const currentQ = questions[currentIdx] || null;
    const answeredCount = Object.keys(userAnswers).length;
    const isFlagged = currentQ && flaggedQuestions[currentQ.id];
    const isTimeLow = timeLeftSeconds <= 180; // < 3 mins warning

    return (
        <div className="practice-session-shell practice-exam-session max-w-3xl mx-auto my-4 px-4">
            {/* Exam Header: Title, Level, Live Countdown */}
            <div className={`practice-exam-toolbar p-4 rounded-2xl border-2 mb-4 flex items-center justify-between shadow-lg ${cardBg}`}>
                <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-xl text-xs font-black bg-blue-600 text-white shadow-sm">
                        JLPT N{selectedLevel}
                    </span>
                    <span className={`text-xs font-bold hidden sm:inline ${subTextColor}`}>
                        {currentQ?.sectionTitle}
                    </span>
                </div>

                {/* Countdown Timer */}
                <div className={`practice-timer flex items-center gap-2 px-3 py-1.5 rounded-xl border-2 font-mono font-black text-sm transition-all ${
                    isTimeLow
                        ? 'border-red-500 bg-red-500/10 text-red-500 animate-pulse'
                        : 'border-blue-500/40 bg-blue-500/10 text-blue-500'
                }`}>
                    <Timer aria-hidden="true" className="h-4 w-4" />
                    <span>{formatTime(timeLeftSeconds)}</span>
                </div>

                {/* Finish Exam Button */}
                <button
                    type="button"
                    onClick={() => setShowSubmitConfirm(true)}
                    className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-sm transition"
                >
                    Selesai Ujian
                </button>
            </div>

            {/* Question Quick Navigator Grid Drawer */}
            <div className={`practice-exam-navigator p-3 rounded-2xl border mb-4 ${isDark ? 'bg-black/20 border-gray-800' : 'bg-gray-50 border-gray-100'}`}>
                <div className="flex items-center justify-between mb-2">
                    <span className={`text-[10px] font-black uppercase tracking-wider ${subTextColor}`}>
                        Nomor Soal ({answeredCount} / {questions.length} Dijawab)
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600">
                        <Flag aria-hidden="true" className="h-3 w-3" />
                        Ditandai ragu
                    </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                    {questions.map((q, i) => {
                        const isAns = !!userAnswers[q.id];
                        const isCur = i === currentIdx;
                        const isFlg = !!flaggedQuestions[q.id];

                        return (
                            <button
                                key={q.id}
                                type="button"
                                onClick={() => setCurrentIdx(i)}
                                aria-current={isCur ? 'step' : undefined}
                                aria-label={`Soal ${i + 1}${isAns ? ', sudah dijawab' : ', belum dijawab'}${isFlg ? ', ditandai ragu' : ''}`}
                                className={`practice-exam-nav-button w-8 h-8 rounded-lg font-bold text-xs transition relative ${
                                    isCur
                                        ? 'border-2 border-blue-500 text-blue-500 font-black'
                                        : isAns
                                        ? 'bg-blue-600 text-white'
                                        : `${isDark ? 'bg-zinc-800 text-gray-300' : 'bg-gray-200 text-gray-700'} hover:bg-gray-300 dark:hover:bg-zinc-700`
                                }`}
                            >
                                {i + 1}
                                {isFlg && (
                                    <Flag aria-hidden="true" className="absolute -right-1 -top-1 h-3 w-3 fill-current text-amber-500" />
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Active Question Box */}
            {currentQ && (
                <div className={`practice-exam-question p-6 sm:p-8 rounded-3xl border-2 shadow-xl mb-4 ${cardBg}`}>
                    {/* Dokkai Passage if exists */}
                    {currentQ.passage && (
                        <div className={`p-4 rounded-2xl border border-dashed mb-6 font-japanese text-sm sm:text-base leading-loose ${
                            isDark ? 'bg-black/30 border-gray-800' : 'bg-blue-50/50 border-blue-200'
                        }`}>
                            <div className="text-[10px] font-black uppercase tracking-widest text-blue-500 mb-2">
                                <BookOpen aria-hidden="true" className="mr-1 inline h-4 w-4" />
                                Teks Bacaan:
                            </div>
                            {currentQ.passage}
                        </div>
                    )}

                    {/* Choukai Audio Player if exists */}
                    {currentQ.audioScript && (
                        <div className={`practice-audio-panel p-4 rounded-2xl border mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                            isDark ? 'bg-blue-950/20 border-blue-900/50' : 'bg-blue-50/70 border-blue-200'
                        }`}>
                            <div>
                                <div className="text-[10px] font-black uppercase tracking-widest text-blue-500 mb-1">
                                    <Headphones aria-hidden="true" className="mr-1 inline h-4 w-4" />
                                    Audio Choukai (Listening)
                                </div>
                                <div className={`text-xs ${subTextColor}`}>
                                    Sisa pemutaran: {Math.max(0, (currentQ.maxPlays || 2) - (audioPlayCounts[currentQ.id] || 0))} dari {currentQ.maxPlays || 2} kali
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => (isSpeaking ? stopChoukaiAudio() : playChoukaiAudio(currentQ))}
                                    disabled={!isSpeaking && (audioPlayCounts[currentQ.id] || 0) >= (currentQ.maxPlays || 2)}
                                    className={`px-4 py-2.5 rounded-xl font-bold text-xs transition flex items-center gap-2 ${
                                        isSpeaking
                                            ? 'bg-red-600 hover:bg-red-700 text-white'
                                            : (audioPlayCounts[currentQ.id] || 0) >= (currentQ.maxPlays || 2)
                                            ? 'bg-gray-300 dark:bg-zinc-800 text-gray-500 cursor-not-allowed'
                                            : 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm'
                                    }`}
                                >
                                    {isSpeaking
                                        ? <Square aria-hidden="true" className="h-4 w-4" />
                                        : <Play aria-hidden="true" className="h-4 w-4" />}
                                    <span>
                                        {isSpeaking
                                            ? 'Hentikan Audio'
                                            : (audioPlayCounts[currentQ.id] || 0) >= (currentQ.maxPlays || 2)
                                            ? 'Batas Putar Habis'
                                            : 'Putar Audio'}
                                    </span>
                                </button>
                            </div>
                        </div>
                    )}

                    <div className="flex items-center justify-between mb-4">
                        <span className="text-xs font-black uppercase tracking-wider text-blue-500">
                            Soal {currentIdx + 1} dari {questions.length}
                        </span>

                        <button
                            type="button"
                            onClick={() =>
                                setFlaggedQuestions((prev) => ({
                                    ...prev,
                                    [currentQ.id]: !prev[currentQ.id],
                                }))
                            }
                            className={`px-3 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1 ${
                                isFlagged
                                    ? 'bg-amber-500/20 text-amber-500 border border-amber-500/40'
                                    : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-200'
                            }`}
                        >
                            <Flag aria-hidden="true" className="h-4 w-4" />
                            <span>{isFlagged ? 'Ditandai Ragu' : 'Tandai Ragu (F)'}</span>
                        </button>
                    </div>

                    {/* Question Subtext & Prompt */}
                    {currentQ.subtext && (
                        <p className={`text-xs mb-2 ${subTextColor}`}>{currentQ.subtext}</p>
                    )}
                    <h3 className="font-japanese font-black text-xl sm:text-2xl leading-relaxed mb-6 text-foreground">
                        {currentQ.question}
                    </h3>

                    {/* 4 Multiple Choice Options */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {currentQ.options.map((opt, i) => {
                            const isSelected = userAnswers[currentQ.id] === opt.id;
                            const optionLetters = ['A', 'B', 'C', 'D'];

                            return (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() =>
                                        setUserAnswers((prev) => ({
                                            ...prev,
                                            [currentQ.id]: opt.id,
                                        }))
                                    }
                                    aria-pressed={isSelected}
                                    className={`practice-answer-option p-4 rounded-2xl border-2 text-left transition flex items-center gap-3 ${
                                        isSelected
                                            ? 'border-blue-600 bg-blue-600/10 shadow-md shadow-blue-500/10'
                                            : 'border-[var(--border-color)] hover:border-blue-400'
                                    }`}
                                >
                                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                                        isSelected ? 'bg-blue-600 text-white' : 'bg-black/5 dark:bg-white/5 text-gray-500'
                                    }`}>
                                        {optionLetters[i]} ({i + 1})
                                    </span>
                                    <span className="font-japanese font-bold text-sm sm:text-base text-foreground">
                                        {opt.text}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Navigation buttons */}
            <div className="flex items-center justify-between gap-3">
                <button
                    type="button"
                    onClick={() => setCurrentIdx((prev) => Math.max(0, prev - 1))}
                    disabled={currentIdx === 0}
                    className={`px-5 py-3 rounded-xl border text-xs font-bold transition ${
                        currentIdx === 0
                            ? 'opacity-40 cursor-not-allowed border-gray-200 dark:border-gray-800'
                            : 'border-[var(--border-color)] hover:border-blue-500 text-foreground'
                    }`}
                >
                    &larr; Soal Sebelumnya
                </button>

                {currentIdx < questions.length - 1 ? (
                    <button
                        type="button"
                        onClick={() => setCurrentIdx((prev) => prev + 1)}
                        className="practice-primary-action px-6 py-3 rounded-xl text-xs font-bold transition"
                    >
                        Soal Berikutnya &rarr;
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={() => setShowSubmitConfirm(true)}
                        className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md transition"
                    >
                        Selesai & Kumpulkan
                    </button>
                )}
            </div>

            {/* Submit Confirmation Modal */}
            {showSubmitConfirm && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className={`practice-mode-panel max-w-md w-full p-6 rounded-3xl border-2 shadow-2xl animate-in zoom-in-95 duration-150 ${cardBg}`}>
                        <h3 className={`text-xl font-black mb-2 ${textColor}`}>Kumpulkan Ujian Sekarang?</h3>
                        <p className={`text-xs leading-relaxed mb-4 ${subTextColor}`}>
                            {answeredCount < questions.length ? (
                                <span className="text-amber-500 font-bold">
                                    <AlertTriangle aria-hidden="true" className="mr-1 inline h-4 w-4" />
                                    Perhatian: Kamu baru menjawab {answeredCount} dari {questions.length} soal. Masih ada {questions.length - answeredCount} soal yang belum terisi!
                                </span>
                            ) : (
                                'Semua soal telah kamu jawab. Setelah dikumpulkan, nilaimu akan dihitung secara resmi.'
                            )}
                        </p>
                        <div className="flex gap-2 justify-end">
                            <button
                                type="button"
                                onClick={() => setShowSubmitConfirm(false)}
                                className="px-4 py-2.5 rounded-xl border border-[var(--border-color)] text-xs font-bold text-foreground"
                            >
                                Kembali Periksa
                            </button>
                            <button
                                type="button"
                                onClick={finishExam}
                                className="practice-primary-action px-5 py-2.5 rounded-xl text-xs font-bold"
                            >
                                Ya, Kumpulkan Sekarang
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
