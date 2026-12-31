import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useGameStore } from '../../stores/gameStore';
import { useAuth } from '../../context/AuthContext';
import { appToast as toast } from '@/components/common/AppMessage';
import { Lightbulb, LogOut, ShieldAlert, X } from 'lucide-react';

export const GameControls = () => {
  const router = useRouter();
  const { gameState, useHint: requestHint, resetGame } = useGameStore();
  const { user, deductTtsPoints, resetTtsSession } = useAuth();
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [resetting, setResetting] = useState(false);

  const saveAndCloseDialog = () => {
    setShowExitConfirm(false);
    toast.success('Progres teka-teki silang tersimpan di perangkat ini.');
  };

  const exitAndReset = async () => {
    setResetting(true);
    try {
      if (user && gameState.ttsSessionId) {
        await resetTtsSession(gameState.ttsSessionId);
      }
      resetGame();
      setShowExitConfirm(false);
      toast.success(
        user
          ? 'Sesi teka-teki silang dihapus dan poin dikembalikan ke jumlah poin semula.'
          : 'Sesi teka-teki silang dihapus.'
      );
      router.push('/');
    } catch (error) {
      toast.error(error.message || 'Poin sesi gagal direset.');
    } finally {
      setResetting(false);
    }
  };

  if (!gameState.grid) return null;

  const HINT_COST = 10;
  const canAffordHint = gameState.score >= HINT_COST || gameState.userPoints >= HINT_COST;

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
      <button
        onClick={() => requestHint(deductTtsPoints)}
        disabled={gameState.isCompleted || !canAffordHint}
        className="flex min-h-11 items-center gap-2 rounded-xl border border-accent-green/20 bg-accent-green/10 px-4 py-2 font-bold text-accent-green transition-colors hover:bg-accent-green/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-green disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Lightbulb size={18} />
        <span>Hint (-{HINT_COST} pt)</span>
      </button>

      <button
        onClick={() => setShowExitConfirm(true)}
        className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--background)] px-4 py-2 font-bold text-foreground transition-colors hover:border-accent-blue/30 hover:bg-accent-blue/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-blue"
      >
        <LogOut size={18} />
        <span>Keluar</span>
      </button>

      {showExitConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-white/20 bg-[var(--card-bg)] shadow-2xl shadow-slate-950/30">
            <div className="flex items-start justify-between bg-gradient-to-br from-rose-500 to-orange-500 p-5 text-white">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20">
                  <ShieldAlert size={24} />
                </div>
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.18em] text-white/75">Keluar permainan</p>
                  <h2 className="text-lg font-black">Yakin ingin keluar?</h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="rounded-full p-1 text-white/75 transition-colors hover:bg-white/15 hover:text-white"
                aria-label="Tutup dialog keluar"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-5">
              <p className="text-sm leading-relaxed text-[var(--foreground)]/70">
                <strong>Simpan</strong> mempertahankan progres dan poin sesi.{' '}
                <strong>Keluar</strong>{' '}
                {user
                  ? 'menghapus sesi ini dan mengembalikan poin hint serta poin hasil penyelesaian ke jumlah poin semula.'
                  : 'menghapus sesi ini.'}
              </p>
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={saveAndCloseDialog}
                  className="min-h-11 rounded-xl border border-[var(--border-color)] px-4 py-2.5 text-sm font-bold text-[var(--foreground)] transition-colors hover:bg-[var(--background)]"
                >
                  Simpan
                </button>
                <button
                  type="button"
                  onClick={exitAndReset}
                  disabled={resetting}
                  className="min-h-11 rounded-xl bg-accent-blue px-4 py-2.5 text-sm font-bold text-white transition-colors hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
                >
                  {resetting ? 'Mereset...' : 'Keluar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
