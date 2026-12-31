'use client';

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { usePractice } from '@/context/PracticeContext';
import { useTheme } from '@/context/ThemeContext';
import { saveGuestResults } from '@/lib/local-analytics';
import { recordPracticeAttemptSRS } from '@/lib/srs';
import { submitPracticeResults, getPracticeQuestions, getMinnaQuestions, API_URL } from '@/lib/api';
import KanjiDetailModal from '@/components/kanji/KanjiDetailModal';
import KotobaDetailModal from '@/components/kotoba/KotobaDetailModal';
import BunpoDetailModal from '@/components/bunpo/BunpoDetailModal';
import { hasKanji } from '@/lib/utils';
import * as wanakana from 'wanakana';
import { appToast as toast } from '@/components/common/AppMessage';
import { AlertTriangle, BookOpen, CheckCircle2, ClipboardList, Clock3, Headphones, Inbox, Volume2, XCircle } from 'lucide-react';

/**
 * Sanitizes reading text to ensure it's Japanese Kana.
 * Fixes common issues like Romaji or accidental Korean characters from OCR/input errors.
 */
const sanitizeReading = (text) => {
    if (!text) return '';
    // 1. Convert Romaji to Hiragana (Wanakana handles this well)
    let clean = wanakana.toHiragana(text);

    // 2. Special fix for the common '가' (Korean) vs 'が' (Japanese) issue
    clean = clean.replace(/가/g, 'が');

    return clean;
};

function PracticeContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { setIsPracticing } = usePractice();
    const { user } = useAuth();
    const { theme, mounted } = useTheme();
    const isLoggingOut = useRef(false);

    // Get config from URL
    const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit')) : 10;
    const level = searchParams.get('level') || null;
    const type = searchParams.get('type') || 'kanji';
    const unit = searchParams.get('unit') || null;
    const mode = searchParams.get('mode') || 'choice';
    const source = searchParams.get('source') || 'jlpt';
    const book = searchParams.get('book') || null;
    const chapter = searchParams.get('chapter') || null;
    const initialTimer = searchParams.get('timer') ? parseInt(searchParams.get('timer')) * 60 : null;
    const [timeLeft, setTimeLeft] = useState(initialTimer);

    const [questions, setQuestions] = useState([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [selectedOption, setSelectedOption] = useState(null);
    const [typedAnswer, setTypedAnswer] = useState('');
    const [isAnswered, setIsAnswered] = useState(false);
    const [score, setScore] = useState(0);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [results, setResults] = useState([]);
    const [finished, setFinished] = useState(false);
    const [showRegisterPrompt, setShowRegisterPrompt] = useState(false);
    const [error, setError] = useState(null);
    const [detailView, setDetailView] = useState(null);
    const [showReadingManual, setShowReadingManual] = useState(false);
    const [showKanjiReadings, setShowKanjiReadings] = useState(false);
    const [audioPlaying, setAudioPlaying] = useState(false);
    const audioPlayingRef = useRef(false);
    const lastAutoplayedIndex = useRef(-1);
    const nextTimeoutRef = useRef(null);
    const timerIdRef = useRef(null);

    const setAudioPlayingState = (val) => {
        audioPlayingRef.current = val;
        setAudioPlaying(val);
    };

    const playLocalSpeech = useCallback((currentQ) => {
        if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();

            let textToSpeak = '';
            if (currentQ.type === 'kana') {
                textToSpeak = currentQ.character;
            } else {
                let cleanWord = (currentQ.character || '').split(' ')[0].split('(')[0].split('（')[0];
                textToSpeak = currentQ.reading || cleanWord;
            }

            const utterance = new SpeechSynthesisUtterance(textToSpeak);
            utterance.lang = 'ja-JP';
            utterance.rate = 0.75;
            utterance.onend = () => setAudioPlayingState(false);
            utterance.onerror = () => setAudioPlayingState(false);
            window.speechSynthesis.speak(utterance);
        } else {
            setAudioPlayingState(false);
        }
    }, []);

    const playQuestionAudio = useCallback((currentQ) => {
        if (!currentQ || audioPlayingRef.current) return;
        setAudioPlayingState(true);

        const isKana = currentQ.type === 'kana';
        const vocabId = currentQ.id;

        if (!isKana && vocabId && !vocabId.startsWith('kana-')) {
            const audioUrl = `${API_URL}/content/vocab/${vocabId}/audio`;

            const audio = new Audio(audioUrl);
            audio.onended = () => setAudioPlayingState(false);
            audio.onerror = () => {
                playLocalSpeech(currentQ);
            };
            audio.play().catch(() => {
                playLocalSpeech(currentQ);
            });
        } else {
            playLocalSpeech(currentQ);
        }
    }, [playLocalSpeech]);

    // Autoplay audio on question change in Kakitori mode
    useEffect(() => {
        if (mode === 'kakitori' && questions.length > 0 && !finished && !loading) {
            if (lastAutoplayedIndex.current === currentIndex) return;
            lastAutoplayedIndex.current = currentIndex;

            const timer = setTimeout(() => {
                if ('speechSynthesis' in window) window.speechSynthesis.cancel();
                setAudioPlayingState(false);
                playQuestionAudio(questions[currentIndex]);
            }, 300);
            return () => clearTimeout(timer);
        }
    }, [currentIndex, questions, loading, finished, mode, playQuestionAudio]);

    const handleFinish = useCallback(async (finalResultsOverride) => {
        if (submitting || finished) return;

        // Cancel any pending auto-advance timeout
        if (nextTimeoutRef.current) {
            clearTimeout(nextTimeoutRef.current);
            nextTimeoutRef.current = null;
        }
        
        // Cancel timer explicitly
        if (timerIdRef.current) {
            clearInterval(timerIdRef.current);
            timerIdRef.current = null;
        }

        setSubmitting(true);
        setError(null);
        const resultsToSubmit = finalResultsOverride || results;

        try {
            if (user) {
                await submitPracticeResults(resultsToSubmit);
            } else {
                saveGuestResults(resultsToSubmit);
            }

            setFinished(true);
            if (!user) setShowRegisterPrompt(true);
            sessionStorage.removeItem('guest_practice_session');
            if (user) {
                toast.success('Latihan selesai! Hasil telah disimpan.', {
                    theme: theme === 'dark' ? 'dark' : 'colored'
                });
            }
        } catch (error) {
            console.error('Failed to finish session:', error);
            setError(`Gagal menyimpan hasil latihan: ${error.message}`);
        } finally {
            setSubmitting(false);
        }
    }, [results, submitting, finished, user, theme]);

    // Timer logic
    useEffect(() => {
        if (initialTimer === null || finished || loading) return;

        if (timeLeft <= 0) {
            handleFinish();
            return;
        }

        const timerId = setInterval(() => {
            setTimeLeft((prev) => prev - 1);
        }, 1000);
        
        timerIdRef.current = timerId; // Simpan timerId ke ref

        return () => {
            clearInterval(timerId);
            timerIdRef.current = null;
        };
    }, [timeLeft, initialTimer, finished, loading, handleFinish]);

    const formatTime = (seconds) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    // Load questions or restore session
    useEffect(() => {
        async function loadQuestions() {
            try {
                let data;
                if (source === 'minna') {
                    data = await getMinnaQuestions({ limit, book, chapter, type: mode });
                } else {
                    data = await getPracticeQuestions({ limit, level, type, unit });
                }
                setQuestions(data);
            } catch (error) {
                console.error('Failed to load questions:', error);
                setError(`Gagal memuat pertanyaan: ${error.message}`);
            } finally {
                setLoading(false);
            }
        }

        if (source === 'minna') {
            router.replace('/practice');
            return;
        }

        localStorage.removeItem('guest_practice_session');

        const cacheVersion = 'v1.2';
        if (sessionStorage.getItem('practice_cache_version') !== cacheVersion) {
            sessionStorage.removeItem('guest_practice_session');
            sessionStorage.setItem('practice_cache_version', cacheVersion);
        }

        const savedSession = sessionStorage.getItem('guest_practice_session');
        if (savedSession) {
            try {
                const session = JSON.parse(savedSession);
                const now = Date.now();
                const sessionMatches =
                    session.type === type &&
                    session.mode === mode &&
                    (session.level || null) === (level || null) &&
                    (session.unit || null) === (unit || null) &&
                    (session.source || 'jlpt') === (source || 'jlpt');

                if (now - session.timestamp < 3600 * 1000 && !session.finished && sessionMatches) {
                    setQuestions(session.questions);
                    setCurrentIndex(session.currentIndex);
                    setScore(session.score);
                    setResults(session.results);
                    if (session.timeLeft !== null) setTimeLeft(session.timeLeft);
                    setLoading(false);
                    return;
                } else {
                    sessionStorage.removeItem('guest_practice_session');
                }
            } catch (e) {
                console.error("Failed to parse saved session", e);
                sessionStorage.removeItem('guest_practice_session');
            }
        }

        loadQuestions();
    }, [limit, level, type, unit, source, book, chapter, mode, router]);

    // Save session state
    useEffect(() => {
        if (!loading && questions.length > 0 && !finished && !isLoggingOut.current) {
            const session = {
                questions,
                currentIndex,
                score,
                results,
                timeLeft,
                timestamp: Date.now(),
                finished: false,
                type,
                mode,
                level,
                unit,
                source
            };
            sessionStorage.setItem('guest_practice_session', JSON.stringify(session));
        }
    }, [questions, currentIndex, score, results, timeLeft, loading, finished, type, mode, level, unit, source]);

    // Set practice state on mount
    useEffect(() => {
        setIsPracticing(true);
        return () => setIsPracticing(false);
    }, [setIsPracticing]);

    // Listen for logout event
    useEffect(() => {
        const handleLogout = () => {
            isLoggingOut.current = true;
        };
        window.addEventListener('auth:logout', handleLogout);
        return () => window.removeEventListener('auth:logout', handleLogout);
    }, []);

    useEffect(() => {
        // Navigation guard handled by Navbar's ConfirmationModal
    }, [finished]);

    const handleTypedAnswerChange = (val) => {
        const kanaVal = wanakana.toKana(val);
        setTypedAnswer(kanaVal);
    };

    const submitTypedAnswer = () => {
        if (isAnswered || !typedAnswer.trim()) return;

        setIsAnswered(true);

        const currentQ = questions[currentIndex];
        const userAns = typedAnswer.trim().toLowerCase();

        let correctAnswers = [];
        if (currentQ.type === 'kana') {
            correctAnswers = [
                currentQ.character.trim().toLowerCase(),
                currentQ.reading ? currentQ.reading.trim().toLowerCase() : ''
            ].filter(Boolean);
        } else {
            const baseReading = currentQ.reading ? currentQ.reading.trim().toLowerCase() : '';
            const rawCharacter = currentQ.character ? currentQ.character.trim().toLowerCase() : '';

            correctAnswers = [
                baseReading,
                wanakana.toHiragana(baseReading),
                wanakana.toKatakana(baseReading),
                rawCharacter,
                wanakana.toHiragana(rawCharacter),
                wanakana.toKatakana(rawCharacter)
            ].filter(Boolean);
        }

        const uniqueCorrectAnswers = Array.from(new Set(correctAnswers));
        const isCorrect = uniqueCorrectAnswers.some(ans => {
            return ans === userAns || wanakana.toHiragana(ans) === wanakana.toHiragana(userAns);
        });

        if (isCorrect) {
            setScore(score + 1);
        }

        // ── Attempt object: menyertakan 'mode' untuk pemisahan statistik ──
        const attempt = {
            question_id: currentQ.id || currentQ.kanji_id,
            type: currentQ.type === 'bunpo' ? 'grammar' : (currentQ.type || 'kanji'),
            character: currentQ.character || currentQ.word || currentQ.title,
            is_correct: isCorrect,
            answer_given: typedAnswer.trim(),
            correct_meaning: currentQ.meaning,
            correct_answer: currentQ.type === 'kana'
                ? `${currentQ.character} (${currentQ.reading})`
                : (currentQ.reading ? sanitizeReading(currentQ.reading) : currentQ.character),
            level: currentQ.level,
            mode: mode  // 'kakitori' atau 'choice'
        };

        const newResults = [...results, attempt];
        setResults(newResults);

        // Otomatis sinkronisasi ke sistem SRS (Spaced Repetition System Anki SM-2)
        try {
            recordPracticeAttemptSRS(attempt);
        } catch (e) {
            console.error('Failed to record SRS attempt:', e);
        }

        const delay = 1000;
        nextTimeoutRef.current = setTimeout(() => {
            if (currentIndex < questions.length - 1) {
                setCurrentIndex(prev => prev + 1);
                setSelectedOption(null);
                setTypedAnswer('');
                setIsAnswered(false);
                setShowReadingManual(false);
                setShowKanjiReadings(false);
            } else {
                handleFinish(newResults);
            }
        }, delay);
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') {
            submitTypedAnswer();
        }
    };

    const handleNext = () => {
        if (nextTimeoutRef.current) {
            clearTimeout(nextTimeoutRef.current);
            nextTimeoutRef.current = null;
        }

        if (currentIndex < questions.length - 1) {
            setCurrentIndex(prev => prev + 1);
            setSelectedOption(null);
            setTypedAnswer('');
            setIsAnswered(false);
            setShowReadingManual(false);
            setShowKanjiReadings(false);
        } else {
            handleFinish();
        }
    };

    const handleOptionSelect = (option) => {
        if (isAnswered) return;

        setSelectedOption(option);
        setIsAnswered(true);

        const isCorrect = option.is_correct;
        if (isCorrect) {
            setScore(score + 1);
        }

        const currentQ = questions[currentIndex];

        // ── Attempt object: menyertakan 'mode' untuk pemisahan statistik ──
        const attempt = {
            question_id: currentQ.id || currentQ.kanji_id,
            type: currentQ.type === 'bunpo' ? 'grammar' : (currentQ.type || 'kanji'),
            character: currentQ.character || currentQ.word || currentQ.title,
            is_correct: isCorrect,
            answer_given: option.text,
            correct_meaning: currentQ.meaning,
            correct_answer: currentQ.options.find(o => o.is_correct)?.text,
            level: currentQ.level,
            mode: mode  // 'kakitori' atau 'choice'
        };

        const newResults = [...results, attempt];
        setResults(newResults);

        // Otomatis sinkronisasi ke sistem SRS (Spaced Repetition System Anki SM-2)
        try {
            recordPracticeAttemptSRS(attempt);
        } catch (e) {
            console.error('Failed to record SRS attempt:', e);
        }

        const delay = 1000;
        nextTimeoutRef.current = setTimeout(() => {
            if (currentIndex < questions.length - 1) {
                setCurrentIndex(prev => prev + 1);
                setSelectedOption(null);
                setIsAnswered(false);
                setShowReadingManual(false);
                setShowKanjiReadings(false);
            } else {
                handleFinish(newResults);
            }
        }, delay);
    };

    const textColor = !mounted ? 'text-gray-900' : (theme === 'dark' ? 'text-white' : 'text-gray-900');
    const subTextColor = !mounted ? 'text-gray-400' : (theme === 'dark' ? 'text-gray-500' : 'text-gray-400');

    const inputBg = !mounted ? 'bg-gray-50' : (theme === 'dark' ? 'bg-black/40' : 'bg-gray-50');
    const borderStyle = !mounted ? 'border-gray-100' : (theme === 'dark' ? 'border-blue-950/30' : 'border-gray-100');

    if (error && !finished) {
        return (
            <div className="practice-state-panel flex flex-col items-center justify-center min-h-[50vh] text-center px-4">
                <AlertTriangle aria-hidden="true" className="mb-4 h-10 w-10 text-[var(--warning)]" />
                <h3 className={`text-2xl font-bold mb-2 transition-colors ${textColor}`}>Terjadi Kesalahan</h3>
                <p className={`mb-6 max-w-md transition-colors ${subTextColor}`}>{error}</p>
                <div className="flex gap-4">
                    <button
                        onClick={() => window.location.reload()}
                        className="bg-blue-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-500/20"
                    >
                        Coba Lagi
                    </button>
                    <button
                        onClick={() => {
                            sessionStorage.removeItem('guest_practice_session');
                            router.push(type ? `/practice?type=${type}` : '/practice');
                        }}
                        className={`font-bold hover:underline transition-colors ${subTextColor}`}
                    >
                        Kembali
                    </button>
                </div>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="practice-state-panel flex flex-col items-center justify-center min-h-[50vh]">
                <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-blue-600 mb-6"></div>
                <div className={`text-xl font-black uppercase tracking-[0.2em] animate-pulse transition-colors ${subTextColor}`}>Memuat pertanyaan...</div>
            </div>
        );
    }

    if (finished) {
        return (
            <div className="practice-state-panel container mx-auto px-4 py-8 flex flex-col items-center justify-center min-h-[60vh] relative z-10">
                <div className={`practice-summary-panel ${theme === 'dark' ? 'bg-[#0a0a0a]/80' : 'bg-white/80'} backdrop-blur-2xl rounded-[2.5rem] sm:rounded-[3rem] shadow-[0_8px_40px_rgb(0,0,0,0.12)] p-4 sm:p-8 max-w-2xl w-full text-center border ${theme === 'dark' ? 'border-white/5' : 'border-white/60'} relative overflow-hidden transition-colors`}>
                    <div className="absolute top-0 inset-x-0 h-2 bg-blue-600"></div>

                    <div className="mb-6">
                        <CheckCircle2 aria-hidden="true" className="mx-auto mb-2 h-10 w-10 text-[var(--success)]" />
                        <h2 className={`text-3xl font-black mb-1 transition-colors ${textColor}`}>Latihan Selesai!</h2>
                        <p className={`text-sm transition-colors ${subTextColor}`}>Kerja bagus hari ini!</p>
                        {user && (
                            <div className="mt-4 inline-flex items-center gap-3 rounded-full border border-blue-600/15 bg-blue-600/5 py-1.5 pl-1.5 pr-4">
                                <div className="relative h-10 w-10 overflow-hidden rounded-full bg-blue-600/10">
                                    {user.profile_image ? (
                                        <Image src={user.profile_image} alt={`Foto profil ${user.username}`} fill sizes="40px" unoptimized className="object-cover" />
                                    ) : (
                                        <span className="flex h-full w-full items-center justify-center font-black text-blue-600">{user.username?.[0]?.toUpperCase()}</span>
                                    )}
                                </div>
                                <span className={`text-sm font-bold ${textColor}`}>{user.username}</span>
                            </div>
                        )}
                        {mode === 'kakitori' && (
                            <div className={`mt-3 text-xs px-3 py-2 rounded-lg font-bold ${theme === 'dark' ? 'bg-blue-950/30 border border-blue-900/40 text-blue-300' : 'bg-blue-50 border border-blue-100 text-blue-700'}`}>
                                <Headphones aria-hidden="true" className="mr-1 inline h-4 w-4" />
                                Sesi Kakitori telah dicatat ke statistik dikte kamu.
                            </div>
                        )}
                    </div>

                    <div className={`${theme === 'dark' ? 'bg-blue-950/20 border-blue-900/40' : 'bg-blue-50 border-blue-100'} rounded-2xl p-6 mb-6 border`}>
                        <div className="text-[10px] text-blue-600 dark:text-blue-300 font-black uppercase tracking-widest mb-2">Skor Akhir</div>
                        <div className="text-7xl font-black text-blue-600 dark:text-blue-400 leading-none mb-2">
                            {score}<span className="text-3xl text-blue-300 dark:text-blue-900">/{questions.length}</span>
                        </div>
                    </div>

                    <div className="mb-8 text-left">
                        <h3 className={`text-lg font-black mb-4 flex items-center gap-2 transition-colors ${textColor}`}>
                            <ClipboardList aria-hidden="true" className="h-5 w-5" />
                            Ringkasan Jawaban
                        </h3>
                        <div className="space-y-3 pr-2">
                            {results.map((res, idx) => (
                                <div
                                    key={idx}
                                    onClick={() => setDetailView({ id: res.question_id, type: res.type })}
                                    className={`p-4 rounded-xl border cursor-pointer hover:scale-[1.01] transition-all transform group border-2 ${res.is_correct ? (theme === 'dark' ? 'bg-green-950/20 border-green-900/40' : 'bg-green-50 border-green-100') : (theme === 'dark' ? 'bg-blue-950/20 border-blue-900/40' : 'bg-blue-50 border-blue-100')} transition-all break-words whitespace-normal`}
                                >
                                    <div className="flex justify-between items-start mb-2">
                                        <div className="flex items-center gap-3">
                                            <span className={`text-2xl font-black ${textColor}`}>{res.character}</span>
                                            <span className={`text-[9px] px-2 py-0.5 rounded-full font-black uppercase ${res.is_correct ? 'bg-green-500 text-white' : 'bg-blue-600 text-white'}`}>
                                                {res.is_correct ? 'Benar' : 'Salah'}
                                            </span>
                                        </div>
                                        <span className={`text-[10px] font-black uppercase tracking-widest ${subTextColor}`}>{res.type}</span>
                                    </div>
                                    <div className="text-sm space-y-1">
                                        <div className={`transition-colors ${textColor}`}>
                                            Jawaban: <span className={`font-black ${res.is_correct ? 'text-green-600 dark:text-green-400' : 'text-blue-700 dark:text-blue-300'}`}>{res.answer_given}</span>
                                        </div>
                                        {!res.is_correct && (
                                            <div className={`transition-colors ${textColor}`}>
                                                Benar: <span className="font-black text-green-600 dark:text-green-400">{res.correct_answer}</span>
                                            </div>
                                        )}
                                        <div className={`italic text-xs pt-1 border-t border-dashed transition-colors ${theme === 'dark' ? 'border-gray-800 text-gray-500' : 'border-gray-200 text-gray-400'}`}>
                                            Arti: {res.correct_meaning}
                                        </div>
                                        <div className="mt-3 pt-2 border-t border-dashed border-gray-200 dark:border-gray-800">
                                            <span className="text-[10px] font-black text-blue-600 dark:text-blue-300 uppercase tracking-widest flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                                                Pelajari Materi <span className="text-sm">→</span>
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <button
                        onClick={() => router.push(user ? '/dashboard' : (type ? `/practice?type=${type}` : '/practice'))}
                        className="w-full bg-gray-900 hover:bg-black text-white px-6 py-4 rounded-xl font-bold transition-all transform hover:scale-[1.02] shadow-xl"
                    >
                        Kembali ke {user ? 'Dashboard' : 'Halaman Latihan'}
                    </button>
                </div>

                {/* Detail View Overlay */}
                {detailView && (
                    <div className="fixed inset-0 z-[110] animate-in fade-in zoom-in duration-300">
                        {detailView.type === 'kanji' && (
                            <KanjiDetailModal
                                id={detailView.id}
                                onClose={() => setDetailView(null)}
                            />
                        )}
                        {(detailView.type === 'vocab' || detailView.type === 'kotoba') && (
                            <KotobaDetailModal
                                id={detailView.id}
                                onClose={() => setDetailView(null)}
                            />
                        )}
                        {detailView.type === 'grammar' && (
                            <BunpoDetailModal
                                id={detailView.id}
                                onClose={() => setDetailView(null)}
                            />
                        )}
                    </div>
                )}

                {showRegisterPrompt && !user && (
                    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="guest-register-title">
                        <button
                            type="button"
                            className="absolute inset-0 bg-black/65 backdrop-blur-sm"
                            aria-label="Tutup ajakan daftar"
                            onClick={() => setShowRegisterPrompt(false)}
                        />
                        <div className={`${theme === 'dark' ? 'bg-neutral-900 border-white/10 text-white' : 'bg-white border-gray-200 text-gray-900'} relative w-full max-w-sm rounded-2xl border p-6 text-center shadow-2xl animate-in fade-in zoom-in duration-200`}>
                            <button
                                type="button"
                                onClick={() => setShowRegisterPrompt(false)}
                                className={`absolute right-3 top-3 rounded-lg p-2 text-lg leading-none transition-colors ${theme === 'dark' ? 'text-gray-400 hover:bg-white/10 hover:text-white' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900'}`}
                                aria-label="Tutup"
                            >
                                ×
                            </button>
                            <BookOpen aria-hidden="true" className="mx-auto mb-3 h-9 w-9 text-blue-600" />
                            <h2 id="guest-register-title" className="mb-2 text-xl font-black">Simpan progres latihanmu</h2>
                            <p className={`mb-6 text-sm leading-relaxed ${theme === 'dark' ? 'text-gray-400' : 'text-gray-600'}`}>
                                Sesi guest ini tersimpan di perangkat ini. Daftar agar progres latihan berikutnya tersimpan di akunmu.
                            </p>
                            <div className="flex gap-3">
                                <button
                                    type="button"
                                    onClick={() => setShowRegisterPrompt(false)}
                                    className={`flex-1 rounded-xl px-4 py-3 text-sm font-bold transition-colors ${theme === 'dark' ? 'bg-white/10 text-white hover:bg-white/15' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                                >
                                    Nanti
                                </button>
                                <Link
                                    href="/login"
                                    className="flex-1 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-blue-700"
                                >
                                    Masuk / Daftar
                                </Link>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    if (questions.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[50vh] text-center px-4">
                <Inbox aria-hidden="true" className="mb-4 h-10 w-10 text-[var(--text-muted)] opacity-60" />
                <h3 className={`text-2xl font-black mb-2 transition-colors ${textColor}`}>Tidak ada soal ditemukan</h3>
                <p className={`mb-6 transition-colors ${subTextColor}`}>Coba ubah filter level atau materi latihan.</p>
                <button
                    onClick={() => {
                        sessionStorage.removeItem('guest_practice_session');
                        router.push(type ? `/practice?type=${type}` : '/practice');
                    }}
                    className="text-blue-600 font-bold hover:underline"
                >
                    &larr; Kembali
                </button>
            </div>
        );
    }

    const currentQuestion = questions[currentIndex];
    const canRevealReading = !isAnswered && (
        (currentQuestion.type === 'kanji' && Boolean(currentQuestion.reading)) ||
        (currentQuestion.type === 'vocab' && Boolean(currentQuestion.reading) && hasKanji(currentQuestion.character))
    );
    const toggleReading = () => {
        if (!canRevealReading) return;

        if (currentQuestion.type === 'kanji') {
            setShowKanjiReadings((visible) => !visible);
        } else {
            setShowReadingManual((visible) => !visible);
        }
    };
    const progressPercent = ((currentIndex + 1) / questions.length) * 100;

    return (
        <div className="practice-session-shell w-full max-w-5xl mx-auto px-2 sm:px-4 py-3 sm:py-6 min-h-[calc(100dvh-5rem)] flex flex-col justify-between">
            {/* Header / Progress */}
            <div className="practice-session-header mb-4 sm:mb-8">
                <div className="flex justify-between items-end mb-2">
                    <span className={`text-[10px] sm:text-xs font-black uppercase tracking-widest transition-colors ${subTextColor}`}>Progress Latihan</span>
                    <div className="flex items-center gap-2 sm:gap-3">
                        {initialTimer !== null && (
                            <span className={`font-mono font-black text-base sm:text-lg flex items-center gap-1.5 sm:gap-2 ${timeLeft < 30 ? 'text-blue-600 animate-pulse' : textColor}`}>
                                <Clock3 aria-hidden="true" className="h-4 w-4" /> {formatTime(timeLeft)}
                            </span>
                        )}
                        <span className="bg-blue-600 text-white px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-tighter">
                            {currentIndex + 1} / {questions.length}
                        </span>
                    </div>
                </div>
                <div className={`practice-progress-track h-2.5 sm:h-3 rounded-full overflow-hidden transition-colors shadow-inner ${theme === 'dark' ? 'bg-black/40 border border-white/5' : 'bg-gray-100 border border-gray-200'}`}>
                    <div
                        className="practice-progress-fill h-full bg-gradient-to-r from-blue-600 to-sky-500 transition-all duration-500 ease-out relative"
                        style={{ width: `${progressPercent}%` }}
                    >
                        <div className="absolute inset-0 bg-white/20 animate-pulse"></div>
                    </div>
                </div>
            </div>

            {/* Question Card */}
            <div className={`practice-question-panel ${theme === 'dark' ? 'bg-[#0a0a0a]/70' : 'bg-white/70'} backdrop-blur-2xl rounded-2xl sm:rounded-[3rem] shadow-[0_8px_30px_rgb(0,0,0,0.08)] p-4 sm:p-6 md:p-8 mb-4 sm:mb-8 text-center border ${theme === 'dark' ? 'border-white/5' : 'border-white/60'} relative flex-grow flex flex-col justify-center transition-all`}>
                {mode === 'kakitori' ? (
                    <div className="mb-4 sm:mb-8 relative p-2 sm:p-4 flex flex-col items-center group transition-all duration-300">
                        <span className={`text-[10px] font-black uppercase tracking-[0.2em] mb-3 sm:mb-4 block transition-colors ${currentQuestion.type === 'kana' ? 'text-blue-600 dark:text-blue-400 font-bold' : subTextColor}`}>
                            {currentQuestion.type === 'kana' ? 'Latihan Kana' : `Kakitori (Latihan Dikte) • N${currentQuestion.level || '5'}`}
                        </span>

                        <div className="practice-audio-panel flex flex-col items-center justify-center p-4 sm:p-6 bg-blue-500/5 rounded-2xl sm:rounded-3xl border border-dashed border-blue-500/20 max-w-sm mx-auto mb-4 w-full">
                            <button
                                onClick={() => playQuestionAudio(currentQuestion)}
                                className={`p-4 sm:p-6 rounded-2xl sm:rounded-[2rem] transition-all duration-300 ${
                                    audioPlaying
                                        ? 'bg-blue-600 text-white animate-pulse shadow-lg shadow-blue-500/30'
                                        : 'bg-[var(--card-bg)] border-2 border-blue-500 text-blue-600 hover:bg-blue-50 hover:text-white shadow-md active:scale-95'
                                } cursor-pointer`}
                                title="Putar Ulang Audio"
                            >
                                <Volume2 className="w-8 h-8 sm:w-12 sm:h-12" />
                            </button>
                            <span className={`text-[11px] sm:text-xs font-black uppercase tracking-wider mt-3 sm:mt-4 ${textColor}`}>
                                {audioPlaying ? 'Sedang Memutar Suara...' : 'Klik untuk Putar Ulang'}
                            </span>
                            {currentQuestion.meaning && (
                                <div className={`mt-3 sm:mt-4 text-xs font-bold ${theme === 'dark' ? 'text-gray-400 bg-blue-950/20' : 'text-gray-500 bg-blue-50'} px-3 sm:px-4 py-2 rounded-xl`}>
                                    Petunjuk Arti: <span className={`font-black ${textColor}`}>{currentQuestion.meaning}</span>
                                </div>
                            )}
                        </div>

                        {isAnswered && (
                            <div className="mt-4 sm:mt-6 animate-fade-in-up">
                                <div className="text-[10px] font-black uppercase tracking-widest text-blue-600 mb-1">Jawaban Yang Benar</div>
                                <div className={`text-3xl sm:text-4xl font-japanese font-black ${currentQuestion.type === 'kana' ? 'text-blue-600 dark:text-blue-400' : textColor}`}>{currentQuestion.character}</div>
                                {currentQuestion.reading && (
                                    <div className="text-lg sm:text-xl text-blue-600 dark:text-blue-400 font-black mt-1">{sanitizeReading(currentQuestion.reading)}</div>
                                )}
                            </div>
                        )}
                    </div>
                ) : (
                    <div
                        role={canRevealReading ? 'button' : undefined}
                        tabIndex={canRevealReading ? 0 : undefined}
                        aria-expanded={canRevealReading ? (currentQuestion.type === 'kanji' ? showKanjiReadings : showReadingManual) : undefined}
                        aria-controls={canRevealReading && currentQuestion.type === 'kanji' ? 'kanji-reading-panel' : undefined}
                        onClick={toggleReading}
                        onKeyDown={(event) => {
                            if (!canRevealReading || event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return;
                            event.preventDefault();
                            toggleReading();
                        }}
                        className={`mb-4 sm:mb-8 relative p-2 sm:p-4 flex flex-col items-center group transition-all duration-300 ${canRevealReading ? 'cursor-pointer hover:bg-blue-500/5 active:scale-[0.99] rounded-2xl sm:rounded-3xl' : ''}`}
                    >
                        <span className={`text-[10px] font-black uppercase tracking-[0.2em] mb-3 sm:mb-4 block transition-colors ${currentQuestion.type === 'kana' ? 'text-blue-600 dark:text-blue-400 font-bold' : subTextColor}`}>
                            {source === 'minna' 
                                ? `Minna ${mode === 'fill_blank' ? 'Isi Kosong' : mode === 'context_match' ? 'Context Match' : 'Latihan'} • Bab ${currentQuestion.chapter}`
                                : (currentQuestion.type === 'kanji' ? 'Kanji' : currentQuestion.type === 'vocab' ? 'Kosakata' : currentQuestion.type === 'kana' ? 'Latihan Kana' : currentQuestion.type === 'particle' ? 'Partikel' : 'Tata Bahasa')
                            }
                        </span>

                        {mode === 'context_match' ? (
                            <div className="flex flex-col items-center">
                                <span className={`text-xs font-black uppercase tracking-widest ${subTextColor} mb-2`}>Cocokkan arti berikut:</span>
                                <div className={`text-lg sm:text-2xl md:text-3xl font-black ${textColor} leading-tight mb-2 px-2 sm:px-4`}>
                                    &quot;{currentQuestion.character}&quot;
                                </div>
                            </div>
                        ) : (
                            <div className={`${
                                (currentQuestion.character?.length || 0) > 50 ? 'text-xs sm:text-sm md:text-base' :
                                (currentQuestion.character?.length || 0) > 20 ? 'text-sm sm:text-base md:text-lg' :
                                (currentQuestion.character?.length || 0) > 10 ? 'text-base sm:text-lg md:text-xl' :
                                (currentQuestion.character?.length || 0) > 5 ? 'text-lg sm:text-xl md:text-2xl' :
                                currentQuestion.type === 'grammar' || currentQuestion.type === 'particle' ? 'text-xl sm:text-3xl md:text-4xl' :
                                'text-4xl sm:text-6xl md:text-7xl lg:text-[5.5rem]'
                            } leading-tight font-black select-none pb-2 break-words transition-colors ${currentQuestion.type === 'kana' ? 'text-blue-600 dark:text-blue-400' : textColor}`}>
                                <ruby className="transition-colors">
                                    {currentQuestion.character}
                                    {currentQuestion.type === 'vocab' &&
                                     currentQuestion.reading &&
                                     hasKanji(currentQuestion.character) && (
                                        <rt className={`text-xs sm:text-sm md:text-xl font-bold transition-all duration-300 ${isAnswered || showReadingManual ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2 group-hover:opacity-100 group-hover:translate-y-0'} ${theme === 'dark' ? 'text-blue-400' : 'text-blue-600'}`}>
                                            {sanitizeReading(currentQuestion.reading)}
                                        </rt>
                                     )}
                                </ruby>
                            </div>
                        )}

                        {/* Onyomi & Kunyomi popup for Kanji questions */}
                        {currentQuestion.type === 'kanji' && currentQuestion.reading && (
                            <div
                                id="kanji-reading-panel"
                                className="practice-kanji-reading-reveal"
                                data-open={showKanjiReadings && !isAnswered}
                                aria-hidden={!showKanjiReadings || isAnswered}
                            >
                                <div className="practice-kanji-reading-reveal-inner">
                                    <div className={`mt-2 mb-2 px-5 py-3 rounded-2xl border-2 border-dashed ${
                                        theme === 'dark' ? 'bg-blue-950/30 border-blue-800/40' : 'bg-blue-50/80 border-blue-200'
                                    }`}>
                                        {(() => {
                                            const readingStr = currentQuestion.reading;
                                            const onMatch = readingStr.match(/On:\s*(.+?)(?:\s*\||$)/);
                                            const kunMatch = readingStr.match(/Kun:\s*(.+?)$/);
                                            const onReading = onMatch ? onMatch[1].trim() : null;
                                            const kunReading = kunMatch ? kunMatch[1].trim() : null;
                                            return (
                                                <div className="flex w-full flex-row items-center justify-center gap-3 sm:gap-6">
                                                    {onReading && onReading !== '-' && (
                                                        <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
                                                            <span className={`text-[10px] font-black uppercase tracking-widest ${theme === 'dark' ? 'text-red-400' : 'text-red-500'}`}>On</span>
                                                            <span className={`min-w-0 break-words text-lg md:text-xl font-bold font-japanese ${theme === 'dark' ? 'text-red-300' : 'text-red-600'}`}>{onReading}</span>
                                                        </div>
                                                    )}
                                                    {kunReading && kunReading !== '-' && (
                                                        <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
                                                            <span className={`text-[10px] font-black uppercase tracking-widest ${theme === 'dark' ? 'text-sky-400' : 'text-sky-600'}`}>Kun</span>
                                                            <span className={`min-w-0 break-words text-lg md:text-xl font-bold font-japanese ${theme === 'dark' ? 'text-sky-300' : 'text-sky-600'}`}>{kunReading}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                    </div>
                                </div>
                            </div>
                        )}

                        {!isAnswered && currentQuestion.type === 'kanji' && (
                            <div className={`text-[9px] mt-2 font-black uppercase tracking-[0.2em] transition-all duration-500 ${showKanjiReadings ? 'opacity-0' : 'opacity-40 animate-pulse'}`}>
                                {showKanjiReadings ? '' : 'Klik untuk lihat cara baca'}
                            </div>
                        )}
                        {!isAnswered && currentQuestion.type === 'vocab' &&
                         currentQuestion.reading && hasKanji(currentQuestion.character) && (
                            <div className={`text-[9px] mt-4 font-black uppercase tracking-[0.2em] transition-all duration-500 ${showReadingManual ? 'opacity-0' : 'opacity-40 animate-pulse'}`}>
                                {showReadingManual ? '' : 'Klik untuk bantuan bacaan'}
                            </div>
                        )}
                    </div>
                )}

                {/* Answer Input or Options */}
                {mode === 'kakitori' ? (
                    <div className="w-full max-w-md mx-auto">
                        {!isAnswered ? (
                            <div className="space-y-4">
                                <input
                                    type="text"
                                    value={typedAnswer}
                                    onChange={(e) => handleTypedAnswerChange(e.target.value)}
                                    onKeyDown={handleKeyDown}
                                    placeholder="Ketik Hiragana / Katakana..."
                                    disabled={isAnswered}
                                    autoFocus
                                    className={`w-full text-center py-4 px-6 text-xl font-bold border-2 ${borderStyle} rounded-2xl outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 transition-all ${inputBg} ${textColor}`}
                                />
                                <button
                                    onClick={submitTypedAnswer}
                                    disabled={isAnswered || !typedAnswer.trim()}
                                    className="w-full bg-gradient-to-r from-blue-600 to-sky-600 hover:from-blue-500 hover:to-sky-500 text-white font-black py-4 rounded-2xl text-lg shadow-lg shadow-blue-500/20 hover:shadow-xl active:scale-98 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                >
                                    Kirim Jawaban (Enter)
                                </button>
                            </div>
                        ) : (
                            <div className={`w-full max-w-md mx-auto p-6 rounded-3xl border-2 border-dashed ${results[currentIndex]?.is_correct ? (theme === 'dark' ? 'bg-green-950/20 border-green-900/40 text-green-400' : 'bg-green-50 border-green-200 text-green-800') : (theme === 'dark' ? 'bg-blue-950/20 border-blue-900/40 text-blue-300' : 'bg-blue-50 border-blue-200 text-blue-800')} flex flex-col items-center justify-center transition-all animate-fade-in-up`}>
                                {results[currentIndex]?.is_correct ? (
                                    <div className="text-center">
                                        <CheckCircle2 aria-hidden="true" className="mx-auto mb-2 h-9 w-9 text-[var(--success)]" />
                                        <span className="text-lg font-black uppercase tracking-wider">Benar!</span>
                                        <p className={`text-sm mt-1 font-bold ${textColor}`}>Ketikan Anda: <span className="font-black text-green-600 dark:text-green-400">{results[currentIndex]?.answer_given}</span></p>
                                    </div>
                                ) : (
                                    <div className="text-center">
                                        <XCircle aria-hidden="true" className="mx-auto mb-2 h-9 w-9 text-[var(--warning)]" />
                                        <span className="text-lg font-black uppercase tracking-wider">Kurang Tepat</span>
                                        <p className={`text-sm mt-1 font-bold ${textColor}`}>Ketikan Anda: <span className="font-black text-blue-600 dark:text-blue-300">{results[currentIndex]?.answer_given || '(kosong)'}</span></p>
                                        <p className={`text-xs mt-2 ${subTextColor}`}>Jawaban benar: <span className="font-black text-green-600 dark:text-green-400">{results[currentIndex]?.correct_answer}</span></p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                ) : (
                    <>
                        {currentQuestion.type === 'kana' && (
                            <p className="mb-3 text-xs font-black uppercase tracking-widest text-blue-600 dark:text-blue-400">
                                Pilih cara baca yang benar
                            </p>
                        )}
                        <div className={`mx-auto grid w-full gap-2.5 sm:gap-3 ${currentQuestion.type === 'kana' ? 'max-w-xl grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
                            {currentQuestion.options.map((option, idx) => {
                                    let btnClass = "p-3 sm:p-4 text-sm sm:text-base md:text-lg font-black border-2 rounded-xl sm:rounded-2xl transition-all duration-300 relative break-words min-h-[50px] flex items-center justify-center text-center ";

                                    if (isAnswered) {
                                        if (option.is_correct) {
                                            btnClass += theme === 'dark' ? "bg-green-900/30 border-green-500 text-green-400 shadow-[0_0_20px_rgba(34,197,94,0.2)] scale-[1.02]" : "bg-green-50 border-green-500 text-green-700 shadow-[0_0_20px_rgba(34,197,94,0.3)] scale-[1.02]";
                                        } else if (selectedOption === option && !option.is_correct) {
                                            btnClass += theme === 'dark' ? "bg-blue-950/40 border-blue-500 text-blue-300 shadow-lg shadow-blue-500/10" : "bg-blue-50 border-blue-500 text-blue-700";
                                        } else {
                                            btnClass += theme === 'dark' ? "bg-black/20 border-gray-900 text-gray-600 opacity-40" : "bg-gray-50 border-gray-100 text-gray-300 opacity-60";
                                        }
                                    } else {
                                        btnClass += `${theme === 'dark' ? 'bg-[#0a0a0a]/50' : 'bg-white/50'} ${borderStyle} ${textColor} hover:border-sky-400 dark:hover:border-sky-700 hover:bg-sky-50 dark:hover:bg-sky-950/30 cursor-pointer hover:shadow-lg transform hover:-translate-y-1 active:scale-95`;
                                    }

                                    return (
                                        <button
                                            key={idx}
                                            disabled={isAnswered}
                                            onClick={() => handleOptionSelect(option)}
                                            aria-pressed={selectedOption === option && !isAnswered}
                                            className={`practice-answer-option ${btnClass}`}
                                        >
                                            <span className="relative z-10">
                                                {option.text}
                                                {isAnswered && option.is_correct && currentQuestion.type === 'kanji' && currentQuestion.meaning && (
                                                    <span className={`block text-xs mt-1 font-bold not-italic ${theme === 'dark' ? 'text-green-300/70' : 'text-green-600/70'}`}>({currentQuestion.meaning})</span>
                                                )}
                                            </span>
                                            {isAnswered && option.is_correct && (
                                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-green-500 text-xl">✓</span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                    </>
                )}

            </div>

            {/* Next Button / Feedback */}
            <div className="h-24 flex items-center justify-center">
                {isAnswered && (
                    <div className="animate-fade-in-up w-full max-w-sm px-4">
                        <button
                            onClick={handleNext}
                            className={`practice-primary-action w-full py-4 rounded-xl font-bold text-white shadow-xl transition-all transform hover:scale-[1.02] active:scale-[0.98] relative overflow-hidden group ${
                                (mode === 'kakitori' ? results[currentIndex]?.is_correct : selectedOption?.is_correct)
                                    ? "bg-gradient-to-r from-green-500 to-emerald-600 shadow-green-500/30"
                                    : "bg-gradient-to-r from-blue-500 to-sky-600 shadow-blue-500/30"
                            }`}
                        >
                            <span className="relative z-10">{currentIndex < questions.length - 1 ? "Lanjut (Klik untuk skip)" : "Lihat Hasil"}</span>
                            <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out z-0"></div>
                        </button>
                        {!(mode === 'kakitori' ? results[currentIndex]?.is_correct : selectedOption?.is_correct) && (
                            <p className={`text-center text-[10px] font-black uppercase tracking-widest mt-4 transition-colors ${subTextColor}`}>Otomatis lanjut dalam 1 detik...</p>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

export default function PracticeRunner() {
    return (
        <Suspense fallback={
            <div className="flex flex-col items-center justify-center min-h-[50vh]">
                <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-blue-600 mb-4"></div>
                <div className="text-xl text-gray-600 font-medium animate-pulse">Memuat latihan...</div>
            </div>
        }>
            <PracticeContent />
        </Suspense>
    );
}