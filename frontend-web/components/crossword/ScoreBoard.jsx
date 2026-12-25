import React from 'react';
import { useGameStore } from '../../stores/gameStore';
import { Trophy, Coins, Sparkles } from 'lucide-react';

export const ScoreBoard = () => {
  const { gameState } = useGameStore();

  if (!gameState.grid) return null;

  const completedCount = gameState.completedWordIds.length;
  const totalWords = gameState.grid.words.length;
  const progress = totalWords ? Math.round((completedCount / totalWords) * 100) : 0;

  return (
    <section aria-label="Progres permainan" className="w-full rounded-3xl border border-[var(--border-color)] bg-[var(--card-bg)] p-4 shadow-lg shadow-slate-950/[0.03] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400/20 to-orange-500/10 text-amber-600 dark:text-amber-300">
            <Trophy aria-hidden="true" size={22} />
          </div>
          <div>
            <div className="text-[10px] font-black uppercase tracking-[0.18em] text-gray-500">Skor permainan</div>
            <div className="mt-0.5 text-2xl font-black leading-none tabular-nums text-foreground">{gameState.score}</div>
          </div>
          {gameState.userPoints > 0 && (
            <div className="ml-1 flex items-center gap-2 border-l border-[var(--border-color)] pl-3 sm:ml-3 sm:pl-5">
              <Coins aria-hidden="true" className="text-accent-gold" size={19} />
              <div>
                <div className="text-[10px] font-bold text-gray-500">Poin akun</div>
                <div className="font-black leading-tight tabular-nums text-foreground">{gameState.userPoints}</div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs font-semibold text-gray-600 dark:text-gray-300 sm:gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-green/10 px-3 py-1.5 text-accent-green">
            <Sparkles aria-hidden="true" size={14} /> {completedCount} dari {totalWords} kata
          </span>
          <span className="rounded-full border border-[var(--border-color)] px-3 py-1.5">{gameState.hintsUsed} hint</span>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
          <span className="font-bold text-foreground">Progres teka-teki</span>
          <span className="font-black tabular-nums text-accent-green">{progress}%</span>
        </div>
        <div
          role="progressbar"
          aria-label="Progres kata yang diselesaikan"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          className="h-2.5 overflow-hidden rounded-full bg-[var(--background)]"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-accent-blue to-accent-green transition-[width] duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </section>
  );
};
