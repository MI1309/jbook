import React, { useState } from 'react';
import { useGameStore } from '../../stores/gameStore';
import { BookOpen, Keyboard, Languages, MousePointerClick, Play, Sparkles, Trophy } from 'lucide-react';
import { clsx } from 'clsx';

export const LevelSelector = () => {
  const { gameState, startGame } = useGameStore();
  const [selectedMode, setSelectedMode] = useState('kanji');
  const [selectedLevel, setSelectedLevel] = useState('5');
  const [isLoading, setIsLoading] = useState(false);

  const modes = [
    { id: 'kanji', name: 'Tantangan Kanji', sample: '漢字', desc: 'Kenali kanji dan isi setiap kotak dengan pilihan karakter.' },
    { id: 'hiragana', name: 'Latihan Hiragana', sample: 'あいう', desc: 'Latih membaca dan mengetik kosakata hiragana.' }
  ];
  const levels = [
    { value: '5', label: 'N5' },
    { value: '4', label: 'N4' },
    { value: '3', label: 'N3' },
    { value: null, label: 'Semua' }
  ];

  const handleStart = async () => {
    setIsLoading(true);
    try {
      await startGame(selectedLevel, selectedMode);
    } finally {
      setIsLoading(false);
    }
  };

  if (gameState.grid) return null;

  return (
    <div className="w-full overflow-hidden rounded-3xl border border-[var(--border-color)] bg-[var(--card-bg)] text-left shadow-xl shadow-slate-950/[0.05]">
      <div className="relative overflow-hidden border-b border-[var(--border-color)] bg-gradient-to-br from-accent-blue/[0.08] via-transparent to-accent-green/[0.1] px-5 py-6 sm:px-8 sm:py-8">
        <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-14 font-japanese text-[150px] font-black leading-none text-accent-green/[0.06]">語</div>
        <p className="relative flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-accent-green sm:text-xs">
          <Sparkles aria-hidden="true" size={14} /> Teka-teki kosakata Jepang
        </p>
        <h2 className="relative mt-2 text-2xl font-japanese font-black text-[var(--foreground)] sm:text-3xl">Pilih tantanganmu</h2>
        <p className="relative mt-2 max-w-xl text-sm leading-relaxed text-gray-600 dark:text-gray-400">Sesuaikan tingkat dan mode belajar. Progres permainan tersimpan otomatis di perangkat ini.</p>
      </div>

      <div className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(240px,0.9fr)]">
        <div className="min-w-0">
          <fieldset>
            <legend className="mb-3 flex items-center gap-2 text-sm font-black text-foreground">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-blue/10 text-xs font-black text-accent-blue">01</span>
              Pilih level JLPT
            </legend>
            <div className="grid grid-cols-4 gap-2" role="group" aria-label="Pilih level JLPT">
              {levels.map(level => (
                <button
                  key={level.label}
                  type="button"
                  aria-pressed={selectedLevel === level.value}
                  onClick={() => setSelectedLevel(level.value)}
                  className={clsx(
                    'min-h-12 rounded-xl border px-2 text-sm font-black transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-blue',
                    selectedLevel === level.value
                      ? 'border-accent-blue bg-accent-blue text-white shadow-lg shadow-accent-blue/20'
                      : 'border-[var(--border-color)] bg-[var(--background)] text-foreground hover:border-accent-blue/60 hover:bg-accent-blue/5'
                  )}
                >
                  {level.label}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-7">
            <legend className="mb-3 flex items-center gap-2 text-sm font-black text-foreground">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-green/10 text-xs font-black text-accent-green">02</span>
              Pilih mode belajar
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {modes.map(mode => (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={selectedMode === mode.id}
                  onClick={() => setSelectedMode(mode.id)}
                  className={clsx(
                    'group relative flex min-h-36 flex-col rounded-2xl border-2 p-4 text-left transition duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-green',
                    selectedMode === mode.id
                      ? 'border-accent-green bg-accent-green/[0.07] shadow-lg shadow-accent-green/10'
                      : 'border-[var(--border-color)] bg-[var(--card-bg)] hover:-translate-y-0.5 hover:border-accent-green/50 hover:shadow-md'
                  )}
                >
                  <span className="mb-3 flex w-full items-start justify-between gap-2">
                    <span className={clsx('flex h-10 w-10 items-center justify-center rounded-xl', selectedMode === mode.id ? 'bg-accent-green/15 text-accent-green' : 'bg-[var(--background)] text-gray-500')}>
                      <Languages aria-hidden="true" size={19} />
                    </span>
                    <span className={clsx('font-japanese text-xl font-black tracking-wide', selectedMode === mode.id ? 'text-accent-green' : 'text-gray-500')}>{mode.sample}</span>
                  </span>
                  <span className={clsx('text-sm font-black', selectedMode === mode.id ? 'text-accent-green' : 'text-foreground')}>{mode.name}</span>
                  <span className="mt-1 text-xs leading-relaxed text-gray-600 dark:text-gray-400">{mode.desc}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <button
            type="button"
            onClick={handleStart}
            disabled={isLoading}
            className="mt-5 flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-accent-blue to-accent-green py-3 text-base font-black text-white shadow-lg shadow-accent-blue/20 transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-blue active:scale-[0.99] disabled:cursor-wait disabled:opacity-70"
          >
            {isLoading ? (
              <span className="animate-pulse text-sm">Menyiapkan permainan...</span>
            ) : (
              <>
                <Play aria-hidden="true" fill="currentColor" size={18} />
                Mulai Teka-Teki
              </>
            )}
          </button>
        </div>

        <div className="grid gap-5 rounded-2xl bg-[var(--background)]/70 p-4 sm:grid-cols-[1fr_auto] sm:p-5 lg:grid-cols-1 xl:grid-cols-[1fr_auto]">
          <section aria-labelledby="how-to-play-title">
            <h3 id="how-to-play-title" className="mb-4 flex items-center gap-2 text-sm font-black text-foreground">
              <Keyboard aria-hidden="true" className="text-accent-blue" size={17} /> Cara bermain
            </h3>
            <ol className="space-y-4">
              {[
                { icon: BookOpen, text: 'Pilih level dan mode permainan.' },
                { icon: MousePointerClick, text: 'Pilih kotak awal kata di grid.' },
                { icon: Keyboard, text: 'Ketik jawaban, lalu tekan Enter untuk pindah kata.' },
                { icon: Trophy, text: 'Selesaikan semua kata untuk mengumpulkan poin.' }
              ].map(({ icon: Icon, text }, index) => (
                <li key={text} className="flex items-start gap-3 text-xs leading-relaxed text-gray-600 dark:text-gray-400">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[var(--card-bg)] text-accent-blue shadow-sm">
                    <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                  </span>
                  <span><span className="mr-1 font-bold text-foreground">{index + 1}.</span>{text}</span>
                </li>
              ))}
            </ol>
          </section>

          <div aria-hidden="true" className="hidden items-center justify-center rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] p-3 shadow-sm sm:flex">
            <div className="grid grid-cols-4 gap-1">
              {['', '日', '', '', '', '本', '語', '', '', '', '', '', '', '', '', ''].map((character, index) => (
                <span
                  key={index}
                  className={clsx(
                    'flex h-8 w-8 items-center justify-center rounded-md border text-sm font-bold',
                    character
                      ? 'border-accent-green/40 bg-accent-green/10 text-accent-green'
                      : 'border-[var(--border-color)] bg-[var(--card-bg)] text-transparent'
                  )}
                >
                  {character || '·'}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
