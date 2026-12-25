import React, { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../../stores/gameStore';
import { clsx } from 'clsx';
import { Volume2 } from 'lucide-react';
import { twMerge } from 'tailwind-merge';
import { appToast as toast } from '@/components/common/AppMessage';

export const CluePanel = () => {
  const { gameState, selectCell, inputChar } = useGameStore();
  const clueRefs = useRef({});
  const [voices, setVoices] = useState([]);

  useEffect(() => {
    const loadVoices = () => {
      setVoices(window.speechSynthesis.getVoices());
    };
    loadVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  // Determine which word is currently active
  const activeWordIds = gameState.selectedCell 
    ? gameState.grid?.cells[gameState.selectedCell.row][gameState.selectedCell.col].wordIds 
    : [];
  
  const activeWordId = activeWordIds.find(id => {
    const w = gameState.grid?.words.find(word => word.id === id);
    return w?.direction === gameState.selectedDirection;
  }) || activeWordIds[0];

  // Auto-scroll to active clue (desktop only so mobile screen doesn't jump/scroll down)
  useEffect(() => {
    if (typeof window === 'undefined' || window.innerWidth < 1024) return;

    if (activeWordId && clueRefs.current[activeWordId]) {
      clueRefs.current[activeWordId].scrollIntoView({
        behavior: 'smooth',
        block: 'nearest'
      });
    }
  }, [activeWordId]);

  if (!gameState.grid) return null;

  if (gameState.mode === 'kanji') {
    const kanjiChoices = gameState.grid.choiceBank || [...new Set(gameState.grid.words.flatMap(word => [...word.text]))];
    const isSelectedCellCorrect = gameState.grid.cells[gameState.selectedCell?.row]?.[gameState.selectedCell?.col]?.validationState === 'correct';
    const activeWord = gameState.grid?.words.find(word => word.id === activeWordId);
    const completedCount = gameState.completedWordIds.length;
    const totalWords = gameState.grid.words.length;

    return (
      <div className="w-full rounded-3xl border border-[var(--border-color)] bg-[var(--card-bg)] p-4 shadow-lg shadow-slate-950/[0.04] sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3 border-b border-[var(--border-color)] pb-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-accent-blue">Mode kanji</p>
            <h3 className="mt-1 text-lg font-black text-foreground">Pilih jawaban</h3>
            <p className="mt-1 text-xs font-medium text-gray-600 dark:text-gray-400">Ketuk karakter untuk mengisi kotak aktif.</p>
          </div>
          <span className="shrink-0 rounded-full bg-accent-green/10 px-3 py-1.5 text-xs font-black text-accent-green">{completedCount}/{totalWords}</span>
        </div>

        {activeWord && (
          <div className="mb-4 rounded-2xl border border-accent-blue/15 bg-accent-blue/[0.05] p-3.5">
            <div className="mb-1 flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-accent-blue">
                {gameState.selectedDirection === 'across' ? 'Mendatar' : 'Menurun'}
              </span>
              <span className="text-[10px] font-semibold text-gray-500">· {activeWord.text.length} kotak</span>
            </div>
            <div className="text-sm font-bold leading-snug text-foreground">
              {activeWord.clue}
            </div>
          </div>
        )}

        <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 sm:gap-2.5 xl:grid-cols-4">
          {kanjiChoices.map(char => (
            <button
              key={char}
              type="button"
              onClick={() => inputChar(char)}
              disabled={gameState.isCompleted || isSelectedCellCorrect}
              className="flex h-14 items-center justify-center rounded-2xl border border-[var(--border-color)] bg-[var(--background)] text-2xl font-japanese font-black text-foreground shadow-sm transition duration-150 hover:-translate-y-0.5 hover:border-accent-blue/50 hover:bg-accent-blue/10 hover:text-accent-blue hover:shadow-md active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:h-16"
              aria-label={`Pilih kanji ${char}`}
            >
              {char}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const handleTTS = (wordObj, e) => {
    e.stopPropagation();
    if (!window.speechSynthesis) return;

    // Use the kanji word if available, fallback to hiragana
    const textToSpeak = wordObj.word || wordObj.text;
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = 'ja-JP';
    
    const jaVoice = voices.find(v => v.lang === 'ja-JP' || v.lang === 'ja_JP');
    if (jaVoice) utterance.voice = jaVoice;
    
    window.speechSynthesis.speak(utterance);
  };

  const acrossWords = gameState.grid.words.filter(w => w.direction === 'across');
  const downWords = gameState.grid.words.filter(w => w.direction === 'down');

  const renderClue = (word) => {
    const isActive = word.id === activeWordId;
    const isCompleted = word.isCompleted;
    const cellNum = gameState.grid.cells[word.startRow][word.startCol].number;
    
    const hasKanji = /[\u4e00-\u9faf]/.test(word.word || "");

    return (
      <div 
        key={word.id}
        ref={el => clueRefs.current[word.id] = el}
        className={twMerge(clsx(
          "flex items-start gap-1 rounded-xl border border-transparent p-1 text-sm transition duration-150",
          isActive ? "border-accent-blue/20 bg-accent-blue/[0.07] shadow-sm" : isCompleted ? "bg-accent-green/[0.05]" : "hover:border-[var(--border-color)] hover:bg-[var(--background)]"
        ))}
      >
        <button
          type="button"
          onClick={() => selectCell(word.startRow, word.startCol)}
          aria-current={isActive ? 'true' : undefined}
          className="flex min-w-0 flex-1 items-start gap-2.5 rounded-lg p-1.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent-blue"
        >
          <span className={clsx("flex h-6 min-w-6 items-center justify-center rounded-lg text-[11px] font-black", isActive ? "bg-accent-blue text-white" : "bg-[var(--background)] text-gray-600 dark:text-gray-400")}>{cellNum}</span>
          <span className={clsx("min-w-0 flex-1", isCompleted && "line-through font-medium")}>
            <span className={clsx("block font-semibold leading-snug", isCompleted ? "text-gray-600 dark:text-gray-400" : "text-foreground")}>{word.clue}</span>
            <span className="mt-1 flex items-center gap-2">
              {gameState.mode !== 'kanji' && hasKanji && (
                <span 
                  onClick={(e) => {
                    e.stopPropagation();
                    toast.info(
                      <div>
                        <div className="font-bold text-lg">{word.word}</div>
                        <div className="text-[10px] opacity-80 uppercase tracking-widest mt-1">
                          JLPT N{word.level || gameState.level}
                        </div>
                      </div>,
                      { icon: "🧧" }
                    );
                  }}
                  className="text-accent-blue font-bold bg-accent-blue/10 px-1.5 py-0.5 rounded text-[10px] cursor-help"
                >
                  {word.word}
                </span>
              )}
              <span className="text-gray-600 dark:text-gray-400 text-[10px]">{word.text.length} kotak</span>
            </span>
          </span>
        </button>
        {hasKanji && (
          <button 
            onClick={(e) => handleTTS(word, e)}
            className="mt-1 rounded-lg p-2 text-gray-600 transition-colors hover:bg-accent-blue/10 hover:text-accent-blue dark:text-gray-400"
            title="Dengarkan pengucapan Kanji"
            aria-label={`Dengarkan ${word.word}`}
          >
            <Volume2 size={16} />
          </button>
        )}
        {isCompleted && <span className="mr-1 mt-2 text-green-500" aria-label="Selesai">✓</span>}
      </div>
    );
  };

  return (
    <div className="flex w-full flex-col gap-5 rounded-3xl border border-[var(--border-color)] bg-[var(--card-bg)] p-4 shadow-lg shadow-slate-950/[0.04] sm:p-5 lg:flex-row lg:gap-4">
      <div className="min-w-0 flex-1">
        <h3 className="mb-3 flex items-center gap-2 border-b border-[var(--border-color)] pb-3 text-sm font-black text-accent-blue">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-blue/10">→</span>
          Mendatar
          <span className="ml-auto rounded-full bg-[var(--background)] px-2 py-1 text-[10px] text-gray-500">{acrossWords.filter(word => word.isCompleted).length}/{acrossWords.length}</span>
        </h3>
        <div className="max-h-56 space-y-1 overflow-y-auto pr-1 scroll-smooth lg:max-h-[min(60vh,520px)] lg:pr-2">
          {acrossWords.map(renderClue)}
        </div>
      </div>
      
      <div className="min-w-0 flex-1">
        <h3 className="mb-3 flex items-center gap-2 border-b border-[var(--border-color)] pb-3 text-sm font-black text-accent-green">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-green/10">↓</span>
          Menurun
          <span className="ml-auto rounded-full bg-[var(--background)] px-2 py-1 text-[10px] text-gray-500">{downWords.filter(word => word.isCompleted).length}/{downWords.length}</span>
        </h3>
        <div className="max-h-56 space-y-1 overflow-y-auto pr-1 scroll-smooth lg:max-h-[min(60vh,520px)] lg:pr-2">
          {downWords.map(renderClue)}
        </div>
      </div>
    </div>
  );
};
