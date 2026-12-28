import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import * as wanakana from 'wanakana';
import { appToast as toast } from '@/components/common/AppMessage';
import { getKanjiList, getVocabList, submitPracticeResults } from '@/lib/api';
import { sanitizeCrosswordText } from '@/lib/utils';
import { generateCrosswordGrid, shuffleInPlace } from '../utils/gridGenerator';
import { isHiragana, isValidJapanese } from '../utils/japaneseValidators';
import { hiraganaDakuon, hiraganaGojuon, hiraganaYoon } from '@/data/kana';

console.log("JBook Crossword Engine v2.1 (Manual Mapping Fix) Loaded");

const initialGameState = {
  grid: null,
  mode: null,
  kanjiQuestions: [],
  currentKanjiQuestion: 0,
  selectedKanjiAnswer: null,
  kanjiAnswered: false,
  selectedCell: null,
  selectedDirection: 'across',
  score: 0,
  userPoints: 0, // Points from user account
  hintsUsed: 0,
  isCompleted: false,
  ttsSessionId: null,
  completedWordIds: [],
  gameHistory: [],
  level: '5'
};

export const useGameStore = create(
  persist(
    (set, get) => ({
      gameState: { ...initialGameState },
      user: null,

  startGame: async (level, mode = 'all') => {
    try {
      const response = await getVocabList({ level, limit: 100, page: 1 });
      let kotobaList = response.items || [];
      let kanjiCharacters = null;
      const hiraganaChoiceBank = [...hiraganaGojuon, ...hiraganaDakuon, ...hiraganaYoon]
        .flatMap(item => [...(item.kana || '')])
        .filter(Boolean);

      if (mode === 'kanji') {
        const kanjiResponse = await getKanjiList({ level, limit: 100, page: 1 });
        kanjiCharacters = new Set(
          (kanjiResponse.items || [])
            .map(item => sanitizeCrosswordText(item.character))
            .filter(Boolean)
        );
      }
      
      // 1. Fetch more words if necessary
      const fetchDepth = mode === 'all' ? 3 : 10;
      const minPoolSize = mode === 'kanji' ? 900 : mode === 'hiragana' ? 300 : 50;
      
      if (kotobaList.length < minPoolSize) {
        for (let p = 1; p <= fetchDepth; p++) {
          if (p === 1) continue;
          try {
            const res = await getVocabList({ level, limit: 100, page: p });
            if (res.items && res.items.length > 0) {
               kotobaList.push(...res.items);
              if (kotobaList.length >= minPoolSize) break;
            } else if (p > 10) {
              // If we reached deep pages and getting empty results, stop
              break;
            }
          } catch (e) {}
        }
      }

      // 2. Normalize & Sanitize
      const normalizedKotoba = kotobaList.map(k => {
        const kanjiWord = k.word || k.kanji || k.original_word || "";
        const rawReading = k.reading || k.hiragana || k.furigana || kanjiWord || "";
        
        // Sanitize both word and reading
        const sanitizedWord = sanitizeCrosswordText(kanjiWord);
        // Pre-process reading to handle common patterns before final sanitization
        const cleanReading = rawReading.split(';')[0].split('(')[0];
        const sanitizedReading = sanitizeCrosswordText(cleanReading);
        
        return { ...k, word: sanitizedWord, hiragana: sanitizedReading };
      }).filter(k => k.word && k.hiragana); // Skip empty strings

      // The kanji endpoint can be empty when level visibility filters all results.
      // Kotoba itself remains a reliable source for the characters used in this puzzle.
      if (mode === 'kanji') {
        const kotobaCharacters = normalizedKotoba.flatMap(k => (
          [...(k.word || '')].filter(char => /[\u4e00-\u9faf]/.test(char))
        ));
        kotobaCharacters.forEach(char => kanjiCharacters.add(char));
      }

      // 3. Filter by valid Japanese and Mode
      let validWords = normalizedKotoba.filter(k => k.hiragana && k.hiragana.length > 1 && isValidJapanese(k.hiragana));
      
      if (mode === 'kanji') {
        validWords = validWords.filter(k => /[\u4e00-\u9faf]/.test(k.word || ""));
      } else if (mode === 'hiragana') {
        validWords = validWords.filter(k => !/[\u4e00-\u9faf]/.test(k.word || ""));
      }

      if (validWords.length < 5) {
        throw new Error(`Terlalu sedikit kata (${validWords.length}) untuk membuat grid di mode ini. Coba level lain.`);
      }

      if (mode === 'kanji') {
        validWords = validWords.filter(k => {
          if (!k.word || !/[\u4e00-\u9faf]/.test(k.word) || k.word.length > 20) return false;
          return [...k.word]
            .filter(character => /[\u4e00-\u9faf]/.test(character))
            .every(character => kanjiCharacters?.has(character));
        });
        if (validWords.length < 5) {
          throw new Error(`Terlalu sedikit kata kanji (${validWords.length}) untuk membuat grid. Coba level lain.`);
        }

        validWords = Array.from(
          new Map(validWords.map(word => [word.word, word])).values()
        );
      }

      // Shuffle the level pool before selecting a high-connectivity seed.
      shuffleInPlace(validWords);
      const gridSize = mode === 'kanji' ? 20 : 12;
      const gridOptions = {
        minWords: 5,
        maxWords: 10,
        maxAttempts: 8,
        maxNodes: 300,
        stopAtMinWords: true,
        candidateLimit: mode === 'kanji' ? 40 : undefined,
        maxCandidateBranch: mode === 'kanji' ? 8 : undefined,
        maxPlacementsPerWord: mode === 'kanji' ? 8 : undefined,
        choiceBank: mode === 'kanji' ? [...(kanjiCharacters || [])] : hiraganaChoiceBank,
        choiceBankLimit: mode === 'kanji' ? 12 : null
      };
      let grid = generateCrosswordGrid(validWords, gridSize, gridSize, level, mode === 'kanji', gridOptions);

      for (let retry = 0; mode === 'kanji' && (!grid || grid.words.length < 5) && retry < 3; retry++) {
        grid = generateCrosswordGrid(validWords, gridSize, gridSize, level, true, {
          ...gridOptions,
          maxAttempts: 12,
          maxNodes: 5000,
          candidateLimit: 100,
          maxCandidateBranch: 20,
          maxPlacementsPerWord: 20
        });
      }
      
      if (!grid || grid.words.length < 5) {
        throw new Error("Gagal membuat minimal 5 soal kanji. Silakan coba lagi.");
      }

      set({
        gameState: {
          ...get().gameState,
          grid,
          mode,
          kanjiQuestions: [],
          currentKanjiQuestion: 0,
          selectedKanjiAnswer: null,
          kanjiAnswered: false,
          level,
          ttsSessionId: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
          selectedCell: findFirstCell(grid),
          selectedDirection: 'across',
          isCompleted: false,
          score: 0
        }
      });
    } catch (error) {
      console.error("Error starting game:", error);
      toast.error(error.message || "Terjadi kesalahan saat memulai permainan.");
    }
  },

  selectCell: (row, col) => {
    const { gameState } = get();
    if (!gameState.grid) return;
    
    const cell = gameState.grid.cells[row][col];
    if (cell.isBlock) return;

    let newGrid = gameState.grid;
    if (cell.validationState === 'wrong') {
      newGrid = { ...gameState.grid };
      const targetCell = newGrid.cells[row][col];
      targetCell.userInput = '';
      targetCell.validationState = 'empty';
    }
    
    // Toggle direction if clicking same cell
    let direction = gameState.selectedDirection;
    if (gameState.selectedCell && gameState.selectedCell.row === row && gameState.selectedCell.col === col) {
      direction = direction === 'across' ? 'down' : 'across';
    } else {
      // Auto determine direction based on available words at this cell
      const activeWords = newGrid.words.filter(w => cell.wordIds.includes(w.id));
      if (activeWords.length === 1) {
        direction = activeWords[0].direction;
      }
    }
    
    set({
      gameState: {
        ...gameState,
        grid: newGrid,
        selectedCell: { row, col },
        selectedDirection: direction
      }
    });
  },

  toggleDirection: () => {
    const { gameState } = get();
    set({
      gameState: {
        ...gameState,
        selectedDirection: gameState.selectedDirection === 'across' ? 'down' : 'across'
      }
    });
  },

  inputChar: (fullValue) => {
    const { gameState } = get();
    const { grid, selectedCell } = gameState;
    
    if (!grid || !selectedCell || gameState.isCompleted) return;
    
    const newGrid = { ...grid };
    const cell = newGrid.cells[selectedCell.row][selectedCell.col];

    if (gameState.mode === 'kanji') {
      if (cell.validationState === 'correct') {
        moveToNextCell(get, set);
        return;
      }

      cell.userInput = fullValue;
      if (fullValue === cell.char) {
        cell.validationState = 'correct';
        if (!cell.scoreAwarded) {
          gameState.score += 10;
          cell.scoreAwarded = true;
        }
      } else {
        cell.validationState = 'wrong';
        if (!cell.penaltyApplied) {
          gameState.score = Math.max(0, gameState.score - 5);
          cell.penaltyApplied = true;
        }
      }
      set({ gameState: { ...gameState, grid: newGrid } });
      get().checkAnswer(selectedCell);
      moveToNextCell(get, set);
      return;
    }
    
    if (cell.validationState === 'correct') {
       if (wanakana.toHiragana(fullValue) === wanakana.toHiragana(cell.char)) {
           moveToNextCell(get, set);
           return;
       } else {
           gameState.score = Math.max(0, gameState.score - 10);
           cell.validationState = 'empty';
       }
    }
    
    // Manual mapping for 'n' cases
    let converted = fullValue;
    const isUppercase = /[A-Z]/.test(fullValue);
    const normalizedValue = fullValue.toLowerCase();
    
    // Handle 'nn' -> 'ん'
    if (normalizedValue === 'nn') {
      converted = isUppercase ? 'ン' : 'ん';
    } 
    // Handle 'na', 'ni', 'nu', 'ne', 'no'
    else if (normalizedValue === 'na') converted = isUppercase ? 'ナ' : 'な';
    else if (normalizedValue === 'ni') converted = isUppercase ? 'ニ' : 'に';
    else if (normalizedValue === 'nu') converted = isUppercase ? 'ヌ' : 'ぬ';
    else if (normalizedValue === 'ne') converted = isUppercase ? 'ネ' : 'ね';
    else if (normalizedValue === 'no') converted = isUppercase ? 'ノ' : 'の';
    // Fallback to wanakana
    else {
      converted = isUppercase ? wanakana.toKatakana(fullValue) : wanakana.toHiragana(fullValue);
    }
    
    // Carry-over logic
    let carryOver = '';
    if (converted.length > 1) {
      const firstChar = converted.charAt(0);
      if (wanakana.isKana(firstChar)) {
        converted = firstChar;
        carryOver = fullValue.substring(1);
      }
    }

    // Update current cell
    cell.userInput = converted;
    
    // Check if current cell is now a complete Japanese character and NO Romaji remains
    const isFinished = wanakana.isKana(converted) && !/[a-zA-Z]/.test(converted);
    
    if (isFinished) {
      // Validate current cell (Lenient: compare Hiragana versions of both)
      const inputHira = wanakana.toHiragana(converted);
      const targetHira = wanakana.toHiragana(cell.char);

      if (inputHira === targetHira) {
        cell.validationState = 'correct';
        gameState.score += 10;
      } else {
        cell.validationState = 'wrong';
        gameState.score = Math.max(0, gameState.score - 5);
      }
      
      set({ gameState: { ...gameState, grid: newGrid } });
      get().checkAnswer(selectedCell);
      
      // Move to next cell
      moveToNextCell(get, set);
      
      // If we have carry-over (like the 't' in 'tt'), input it into the next cell
      if (carryOver) {
        setTimeout(() => {
          get().inputChar(carryOver);
        }, 10);
      }
    } else {
      // Still typing romaji
      set({ gameState: { ...gameState, grid: newGrid } });
    }
  },

  deleteChar: () => {
    const { gameState } = get();
    const { grid, selectedCell, selectedDirection } = gameState;
    
    if (!grid || !selectedCell || gameState.isCompleted) return;
    
    const newGrid = { ...grid };
    const cell = newGrid.cells[selectedCell.row][selectedCell.col];
    
    if (cell.validationState === 'correct') {
      gameState.score = Math.max(0, gameState.score - 10);
    }
    cell.userInput = '';
    cell.validationState = 'empty';
    
    set({ gameState: { ...gameState, grid: newGrid } });
    
    // Move backward
    moveToPrevCell(get, set);
  },

  useHint: async (deductPointsFn) => {
    const { gameState } = get();
    const { grid, selectedCell, userPoints, score } = gameState;
    
    if (!grid || !selectedCell || gameState.isCompleted) return;
    
    const cell = grid.cells[selectedCell.row][selectedCell.col];
    if (cell.validationState === 'correct') return;

    // Hint costs 10 points. Priority: game score -> user account points.
    const HINT_COST = 10;
    const canUseGameScore = score >= HINT_COST;
    const canUseAccountPoints = userPoints >= HINT_COST;

    if (!canUseGameScore && !canUseAccountPoints) {
      toast.error("Poin tidak cukup untuk hint (butuh 10 pt)");
      return;
    }

    // If using account points, sync to backend
    if (!canUseGameScore && canUseAccountPoints) {
      if (deductPointsFn) {
        try {
          const updatedUser = await deductPointsFn(HINT_COST, 'hint', gameState.ttsSessionId);
          if (updatedUser) {
            set({
              gameState: {
                ...gameState,
                userPoints: updatedUser.tts_points
              }
            });
          }
        } catch (e) {
          toast.error(e.message || "Gagal menggunakan poin akun untuk hint");
          return;
        }
      } else {
        // Guest or no deduction function provided, but they have enough userPoints (shouldn't happen for guest)
        toast.error("Silakan masuk untuk menggunakan poin akun");
        return;
      }
    }

    cell.userInput = cell.char;
    cell.validationState = 'correct';
    cell.scoreAwarded = true;
    
    set({
      gameState: {
        ...get().gameState,
        score: canUseGameScore ? score - HINT_COST : score,
        hintsUsed: gameState.hintsUsed + 1
      }
    });
    
    get().checkAnswer(selectedCell);
    moveToNextCell(get, set);
  },

  checkAnswer: (changedCell = null) => {
    const { gameState } = get();
    const { grid } = gameState;
    if (!grid) return;
    
    const completedIds = [...gameState.completedWordIds];
    const affectedIds = changedCell
      ? new Set(grid.cells[changedCell.row][changedCell.col].wordIds)
      : new Set(grid.words.map(word => word.id));
    
    for (const word of grid.words) {
      if (!affectedIds.has(word.id)) continue;
      let wordComplete = true;
      for (let i = 0; i < word.text.length; i++) {
        const r = word.direction === 'across' ? word.startRow : word.startRow + i;
        const c = word.direction === 'across' ? word.startCol + i : word.startCol;
        if (grid.cells[r][c].validationState !== 'correct') {
          wordComplete = false;
          break;
        }
      }
      
      if (wordComplete) {
        word.isCompleted = true;
        if (!completedIds.includes(word.id)) {
          completedIds.push(word.id);
          // Bonus streak / completed word logic
        }
      } else {
        word.isCompleted = false;
        const idx = completedIds.indexOf(word.id);
        if (idx !== -1) {
          completedIds.splice(idx, 1);
        }
      }
    }

    const allComplete = grid.words.every(word => word.isCompleted);
    
    set({
      gameState: {
        ...gameState,
        completedWordIds: completedIds,
        isCompleted: allComplete,
      }
    });
    
    if (allComplete) {
      get().submitGame();
    }
  },

  submitGame: async () => {
    const { gameState } = get();
    if (!gameState.grid) return;
    
    try {
      // 1. Submit general practice results (mistakes, etc)
      const results = gameState.grid.words
        .filter(w => w.isCompleted)
        .map(w => ({
          type: 'vocab',
          character: w.word || w.text,
          is_correct: true,
          score: w.text.length * 10,
          created_at: new Date().toISOString()
        }));

      if (results.length > 0) {
        await submitPracticeResults(results);
      }
      
      // NOTE: Point claiming for TTS is handled in CompletionModal.jsx 
      // via AuthContext to ensure user state is updated correctly.
    } catch (e) {
      // Silent fail for 401 or network errors
      if (e.status === 401) return;
      console.error("Failed to submit game progress", e);
    }
  },

  syncUserPoints: (points) => {
    const { gameState } = get();
    if (gameState.userPoints !== points) {
      set({
        gameState: {
          ...gameState,
          userPoints: points
        }
      });
    }
  },

  resetGame: () => {
    set({ gameState: { ...initialGameState } });
  },
  
  // Auth (minimal implementation)
  login: async (credentials) => {
    const res = await jbookApi.login(credentials);
    jbookApi.setToken(res.access_token);
    set({ user: { id: '1', username: credentials.username, email: '', token: res.access_token } });
  },
  
  logout: () => {
    if (typeof window !== 'undefined') localStorage.removeItem('jbook_token');
    set({ user: null });
  }
    }),
    {
      name: 'jbook-crossword-storage-v2',
    }
  )
);

// Helpers for navigation
function findFirstCell(grid) {
  for (let r = 0; r < grid.height; r++) {
    for (let c = 0; c < grid.width; c++) {
      if (!grid.cells[r][c].isBlock) {
        return { row: r, col: c };
      }
    }
  }
  return null;
}

function moveToNextCell(get, set) {
  const { gameState } = get();
  const { grid, selectedCell, selectedDirection } = gameState;
  if (!grid || !selectedCell) return;
  
  let nextRow = selectedCell.row;
  let nextCol = selectedCell.col;
  
  if (selectedDirection === 'across') {
    nextCol++;
  } else {
    nextRow++;
  }
  
  // Check bounds and block
  if (
    nextRow < grid.height && 
    nextCol < grid.width && 
    !grid.cells[nextRow][nextCol].isBlock
  ) {
    set({ gameState: { ...gameState, selectedCell: { row: nextRow, col: nextCol } } });
  }
}

function moveToPrevCell(get, set) {
  const { gameState } = get();
  const { grid, selectedCell, selectedDirection } = gameState;
  if (!grid || !selectedCell) return;
  
  let nextRow = selectedCell.row;
  let nextCol = selectedCell.col;
  
  if (selectedDirection === 'across') {
    nextCol--;
  } else {
    nextRow--;
  }
  
  // Check bounds and block
  if (
    nextRow >= 0 && 
    nextCol >= 0 && 
    !grid.cells[nextRow][nextCol].isBlock
  ) {
    set({ gameState: { ...gameState, selectedCell: { row: nextRow, col: nextCol } } });
  }
}
