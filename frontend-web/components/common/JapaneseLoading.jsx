'use client';

import { useEffect, useState } from 'react';

const KANJI = ['学', '語', '書', '読', '文', '和', '心', '旅', '光', '静', '知', '道'];

export default function JapaneseLoading({
    label = 'Memuat...',
    description,
    className = '',
    surface = false,
}) {
    const [kanjiIndex, setKanjiIndex] = useState(0);

    useEffect(() => {
        const initialRotation = window.setTimeout(() => {
            setKanjiIndex(Math.floor(Math.random() * KANJI.length));
        }, 0);
        const interval = window.setInterval(() => {
            setKanjiIndex((currentIndex) => {
                let nextIndex = Math.floor(Math.random() * (KANJI.length - 1));
                if (nextIndex >= currentIndex) nextIndex += 1;
                return nextIndex;
            });
        }, 1400);

        return () => {
            window.clearTimeout(initialRotation);
            window.clearInterval(interval);
        };
    }, []);

    return (
        <div
            role="status"
            aria-live="polite"
            aria-busy="true"
            className={`flex flex-col items-center justify-center text-center ${surface ? 'rounded-3xl border border-[var(--border-color)] bg-[var(--card-bg)] px-8 py-9 shadow-xl' : ''} ${className}`}
        >
            <div className="relative mb-5 flex h-20 w-20 items-center justify-center">
                <span className="kanji-loading-ring absolute inset-0 rounded-full border-2 border-accent-blue/20 border-t-accent-blue" />
                <span className="kanji-loading-glyph font-japanese text-5xl font-black text-accent-blue" aria-hidden="true">
                    {KANJI[kanjiIndex]}
                </span>
            </div>
            <p className="text-sm font-black tracking-wide text-[var(--foreground)]">{label}</p>
            {description && <p className="mt-1 text-xs text-gray-500">{description}</p>}
            <div className="kanji-loading-track mt-5 h-1.5 w-40 overflow-hidden rounded-full bg-accent-blue/10" aria-hidden="true">
                <span className="kanji-loading-progress block h-full w-2/5 rounded-full bg-accent-blue" />
            </div>
        </div>
    );
}
