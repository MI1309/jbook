'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import changelogData from '@/data/changelog.json';
import { API_URL } from '@/lib/api';
import { isFrontendRefreshExcluded } from '@/lib/frontend-refresh.mjs';

const STORAGE_KEY = 'jbook_last_seen_changelog_version';

export default function ChangelogNotification() {
    const pathname = usePathname();
    const [latestRelease, setLatestRelease] = useState(null);
    const [isOpen, setIsOpen] = useState(false);

    useEffect(() => {
        if (!changelogData || changelogData.length === 0) return;
        let cancelled = false;
        let timer;
        const updateNotification = async () => {
            let latest = changelogData[0];
            if (!isFrontendRefreshExcluded(pathname)) {
                try {
                    const response = await fetch(`${API_URL}/content/changelog`, { cache: 'no-store' });
                    if (!response.ok) throw new Error(`Changelog request failed (${response.status})`);
                    const releases = await response.json();
                    if (!Array.isArray(releases)) throw new Error('Invalid changelog response');
                    if (releases[0]) {
                        latest = {
                            version: releases[0].version,
                            title: releases[0].title,
                            description: releases[0].summary,
                            date: releases[0].release_date,
                        };
                    }
                } catch (error) {
                    console.error('[jbook] Could not load latest changelog notification:', error);
                }
            }
            if (cancelled) return;
            setLatestRelease(latest);

            if (pathname === '/changelog') {
                try {
                    localStorage.setItem(STORAGE_KEY, latest.version);
                } catch (error) {
                    console.warn('[jbook] Could not save last-seen changelog version:', error);
                }
                setIsOpen(false);
                return;
            }

            try {
                const lastSeen = localStorage.getItem(STORAGE_KEY);
                if (lastSeen !== latest.version) {
                    timer = setTimeout(() => {
                        if (!cancelled) setIsOpen(true);
                    }, 1200);
                } else {
                    setIsOpen(false);
                }
            } catch (error) {
                console.warn('[jbook] Could not read last-seen changelog version:', error);
            }
        };
        updateNotification();
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [pathname]);

    const handleDismiss = () => {
        if (latestRelease) {
            try {
                localStorage.setItem(STORAGE_KEY, latestRelease.version);
            } catch (error) {
                console.warn('[jbook] Could not save last-seen changelog version:', error);
            }
        }
        setIsOpen(false);
    };

    if (!isOpen || !latestRelease || pathname === '/changelog') return null;

    return (
        <aside
            aria-label="Pemberitahuan Pembaruan Sistem"
            className="fixed bottom-5 right-5 z-[80] w-[calc(100%-2.5rem)] max-w-sm animate-in fade-in slide-in-from-bottom-5 duration-300"
        >
            <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-background/95 backdrop-blur-md p-4 shadow-2xl dark:shadow-black/50">
                {/* Decorative top accent line */}
                <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary via-sky-400 to-emerald-400" />

                <div className="flex items-start justify-between gap-3 pt-1">
                    <div className="flex items-center gap-2">
                        <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                            Ada Pembaruan Baru
                        </span>
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary border border-primary/20">
                            {latestRelease.version}
                        </span>
                    </div>

                    <button
                        type="button"
                        onClick={handleDismiss}
                        aria-label="Tutup notifikasi"
                        className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <div className="mt-2.5">
                    <h3 className="text-sm font-bold text-foreground line-clamp-1">
                        {latestRelease.title}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                        {latestRelease.description}
                    </p>
                </div>

                <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-border pt-3">
                    <span className="text-[11px] text-muted-foreground">
                        {latestRelease.date}
                    </span>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleDismiss}
                            className="px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                        >
                            Nanti
                        </button>
                        <Link
                            href="/changelog"
                            onClick={handleDismiss}
                            className="inline-flex items-center gap-1 rounded-xl bg-primary px-3 py-1 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-90 active:scale-95 transition-all"
                        >
                            Lihat Apa yang Baru
                            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                            </svg>
                        </Link>
                    </div>
                </div>
            </div>
        </aside>
    );
}
