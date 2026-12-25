'use client';

import React, { useEffect } from 'react';
import { useGameStore } from '../../stores/gameStore';
import { useAuth } from '../../context/AuthContext';
import { LevelSelector } from '../../components/crossword/LevelSelector';
import { ScoreBoard } from '../../components/crossword/ScoreBoard';
import { CrosswordGrid } from '../../components/crossword/CrosswordGrid';
import { GameControls } from '../../components/crossword/GameControls';
import { CluePanel } from '../../components/crossword/CluePanel';
import { CompletionModal } from '../../components/crossword/CompletionModal';
import { Sparkles } from 'lucide-react';

export default function CrosswordPage() {
  const { gameState, syncUserPoints } = useGameStore();
  const { user } = useAuth();

  // Sync user points from auth context to game store
  useEffect(() => {
    if (user && user.tts_points !== undefined) {
      syncUserPoints(user.tts_points);
    }
  }, [user, syncUserPoints]);

  const modeLabel = gameState.mode === 'hiragana' ? 'Hiragana' : 'Kanji';
  const levelLabel = gameState.level ? `JLPT N${gameState.level}` : 'Semua level';

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[var(--background)] font-sans text-[var(--foreground)] selection:bg-accent-blue/20">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-500/10 via-sky-500/5 to-transparent" />
      <div className="relative mx-auto w-full max-w-7xl px-3 py-5 sm:px-6 sm:py-8 lg:px-8">
        <header className="mb-6 flex flex-col items-center text-center sm:mb-8">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-accent-green/20 bg-accent-green/5 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-accent-green sm:text-xs">
            <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
            Belajar sambil bermain
          </div>
          <h1 className="font-japanese text-3xl font-black tracking-tight text-[var(--foreground)] sm:text-4xl md:text-5xl">
            Teka-Teki <span className="bg-gradient-to-r from-accent-blue to-accent-green bg-clip-text text-transparent">Silang Jepang</span>
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-gray-600 dark:text-gray-400 sm:text-base">
            Asah kosakata Jepangmu, satu kotak dan satu kata dalam satu waktu.
          </p>
        </header>

        {!gameState.grid ? (
          <LevelSelector />
        ) : (
          <div className="w-full min-w-0 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <ScoreBoard />
            
            <div className="mt-4 grid w-full min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(340px,0.85fr)] lg:gap-6">
              <section className="min-w-0 overflow-hidden rounded-3xl border border-[var(--border-color)] bg-[var(--card-bg)] p-3 shadow-xl shadow-slate-950/[0.04] sm:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-color)] pb-4">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-accent-green">Papan permainan</p>
                    <h2 className="mt-1 text-lg font-black text-[var(--foreground)] sm:text-xl">Teruskan tantanganmu</h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-accent-blue/15 bg-accent-blue/5 px-3 py-1.5 text-xs font-bold text-accent-blue">{modeLabel}</span>
                    <span className="rounded-full border border-[var(--border-color)] bg-[var(--background)] px-3 py-1.5 text-xs font-bold text-gray-600 dark:text-gray-300">{levelLabel}</span>
                  </div>
                </div>

                <CrosswordGrid />
                <div className="w-full lg:hidden">
                  <CluePanel />
                </div>
                <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-[var(--background)] px-3 py-2 text-center text-xs font-medium text-gray-600 dark:text-gray-400">
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-1 font-bold text-foreground">↵</span>
                  Pilih kotak dan isi jawaban untuk melanjutkan
                </div>
                <GameControls />
              </section>

              <aside className="hidden min-w-0 lg:block">
                <CluePanel />
              </aside>
            </div>
          </div>
        )}

        <CompletionModal />
      </div>
    </div>
  );
};
