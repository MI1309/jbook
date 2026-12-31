'use client';

import './practice.css';
import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { getUserAnalytics, resolveContentId } from '@/lib/api';
import { getGuestAnalytics } from '@/lib/local-analytics';
import PracticeConfig from '@/components/practice/PracticeConfig';
import PracticeRunner from '@/components/practice/PracticeRunner';
import SRSReviewer from '@/components/practice/SRSReviewer';
import MockExamRunner from '@/components/practice/MockExamRunner';
import KanjiDetailModal from '@/components/kanji/KanjiDetailModal';
import KotobaDetailModal from '@/components/kotoba/KotobaDetailModal';
import BunpoDetailModal from '@/components/bunpo/BunpoDetailModal';
import { appToast as toast } from '@/components/common/AppMessage';

function PracticePageContent() {
    const router = useRouter();
    const { theme } = useTheme();
    const { user } = useAuth();
    const searchParams = useSearchParams();
    const isPlaying = searchParams.get('play') === 'true';
    const mode = searchParams.get('mode');
    const level = searchParams.get('level') ? parseInt(searchParams.get('level'), 10) : 5;

    const [analytics, setAnalytics] = useState(null);
    const [detailView, setDetailView] = useState(null); // { id, type }
    const [isLoadingStats, setIsLoadingStats] = useState(true);

    useEffect(() => {
        async function fetchStats() {
            try {
                if (user) {
                    const data = await getUserAnalytics();
                    setAnalytics(data);
                } else {
                    const data = getGuestAnalytics();
                    setAnalytics(data);
                }
            } catch (err) {
                console.error("Failed to fetch stats for practice dashboard", err);
            } finally {
                setIsLoadingStats(false);
            }
        }
        if (!isPlaying) fetchStats();
    }, [user, isPlaying]);

    // Resolve a content ID from its character using the API.
    const handleOpenMistake = async (mistake) => {
        try {
            const id = await resolveContentId(mistake.type, mistake.character);
            if (id) {
                setDetailView({ id, type: mistake.type });
            } else {
                toast.error(`Detail untuk "${mistake.character}" tidak ditemukan.`, {
                    theme: theme === 'dark' ? 'dark' : 'colored'
                });
            }
        } catch (err) {
            console.error('[jbook] handleOpenMistake error:', err);
        }
    };

    return (
        <div className="practice-page-shell relative min-h-screen">
            <div className="practice-page-content w-full max-w-7xl mx-auto px-4 sm:px-6 md:px-8 py-5 sm:py-9">
                {!isPlaying && (
                    <div className="practice-page-header mb-8 sm:mb-10 border-b border-[var(--border-color)] pb-6">
                        <div className="text-center md:text-left">
                            <p className="practice-page-kanji font-japanese text-base font-bold" lang="ja">練習</p>
                            <h1 className="practice-page-heading mt-1 text-3xl sm:text-4xl md:text-5xl font-black tracking-tight">
                                Latihan Bahasa Jepang
                            </h1>
                            <p className="practice-page-description mt-2 max-w-2xl text-sm sm:text-base">
                                Pilih materi dan cara berlatih sesuai tujuanmu.
                            </p>
                        </div>
                    </div>
                )}

            {/* Configuration Section */}
            <div className="mb-8 sm:mb-12">
                {isPlaying ? (
                    mode === 'srs' ? (
                        <SRSReviewer onBack={() => router.push('/practice')} />
                    ) : mode === 'mock-exam' ? (
                        <MockExamRunner onBack={() => router.push('/practice')} initialLevel={level} />
                    ) : (
                        <PracticeRunner />
                    )
                ) : (
                    <div className="space-y-8">
                        <PracticeConfig />
                    </div>
                )}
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
            </div>
        </div>
    );
}

export default function PracticePage() {
    return (
        <Suspense fallback={<div className="practice-loading-state container mx-auto px-4 py-32 text-center text-sm font-semibold">Memuat halaman latihan...</div>}>
            <PracticePageContent />
        </Suspense>
    );
}
