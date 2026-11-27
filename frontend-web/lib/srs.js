'use client';

/**
 * JBook SRS (Spaced Repetition System) Engine
 * Berdasarkan algoritma SM-2 (SuperMemo-2 / Anki)
 *
 * Rumus SM-2:
 * EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
 * EF >= 1.3
 *
 * Interval:
 * Jika q >= 3 (Benar/Ingat):
 *   n = 0 -> I(1) = 1 hari
 *   n = 1 -> I(2) = 3 hari
 *   n > 1 -> I(n) = I(n-1) * EF
 * Jika q < 3 (Salah/Lupa):
 *   n = 0, I = 1 hari
 */

const SRS_STORAGE_KEY = 'jbook_srs_deck_v1';

/**
 * Menghitung interval dan ease factor baru berdasarkan rating SM-2.
 * @param {Object} current - { repetitions, interval, easeFactor }
 * @param {number} grade - Nilai 0-5 (0=Blackout, 1=Lupa, 2=Sulit/Salah, 3=Sulit, 4=Ingat, 5=Mudah)
 */
export function calculateSM2(current = {}, grade = 4) {
    const repetitions = current.repetitions || 0;
    const interval = current.interval || 1;
    const easeFactor = current.easeFactor || 2.5;

    let nextRepetitions = repetitions;
    let nextInterval = interval;
    let nextEaseFactor = easeFactor + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02));

    if (nextEaseFactor < 1.3) {
        nextEaseFactor = 1.3;
    }

    if (grade >= 3) {
        // Jawaban berhasil diingat
        if (repetitions === 0) {
            nextInterval = 1; // Review 1 hari kemudian
        } else if (repetitions === 1) {
            nextInterval = 3; // Review 3 hari kemudian
        } else {
            nextInterval = Math.max(1, Math.round(interval * nextEaseFactor));
        }
        nextRepetitions += 1;
    } else {
        // Gagal mengingat: reset repetisi
        nextRepetitions = 0;
        nextInterval = 1;
        // Penurunan ekstra sedikit saat gagal agar kartu lebih sering muncul
        nextEaseFactor = Math.max(1.3, nextEaseFactor - 0.2);
    }

    const now = new Date();
    // Hitung tanggal review berikutnya (dalam milidetik)
    const nextReviewDate = new Date(now.getTime() + nextInterval * 24 * 60 * 60 * 1000);

    return {
        repetitions: nextRepetitions,
        interval: nextInterval,
        easeFactor: Math.round(nextEaseFactor * 100) / 100,
        nextReviewDate: nextReviewDate.toISOString(),
        lastReviewDate: now.toISOString(),
    };
}

/**
 * Format interval ke string yang ramah dibaca pengguna
 */
export function formatIntervalDays(days) {
    if (!days || days <= 1) return '1 hari';
    if (days < 7) return `${days} hari`;
    if (days < 30) {
        const weeks = Math.round(days / 7);
        return `${weeks} minggu`;
    }
    const months = Math.round(days / 30);
    return `${months} bulan`;
}

/**
 * Menghitung preview interval untuk masing-masing opsi tombol rating (1, 3, 4, 5)
 */
export function previewNextIntervals(item = {}) {
    const current = {
        repetitions: item.repetitions || 0,
        interval: item.interval || 1,
        easeFactor: item.easeFactor || 2.5,
    };

    return {
        1: { grade: 1, label: 'Lupa', intervalText: '1 hari', ...calculateSM2(current, 1) },
        3: { grade: 3, label: 'Sulit', intervalText: formatIntervalDays(calculateSM2(current, 3).interval), ...calculateSM2(current, 3) },
        4: { grade: 4, label: 'Ingat', intervalText: formatIntervalDays(calculateSM2(current, 4).interval), ...calculateSM2(current, 4) },
        5: { grade: 5, label: 'Mudah', intervalText: formatIntervalDays(calculateSM2(current, 5).interval), ...calculateSM2(current, 5) },
    };
}

/**
 * Mengambil seluruh deck SRS dari localStorage
 * @returns {Record<string, Object>} Objek mapping key -> SRSItem
 */
export function getSRSDeck() {
    if (typeof window === 'undefined') return {};
    try {
        const raw = localStorage.getItem(SRS_STORAGE_KEY);
        if (!raw) return {};
        return JSON.parse(raw) || {};
    } catch (e) {
        console.error('Failed to parse SRS deck:', e);
        return {};
    }
}

/**
 * Menyimpan seluruh deck SRS ke localStorage
 */
export function saveSRSDeck(deck) {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(SRS_STORAGE_KEY, JSON.stringify(deck));
        window.dispatchEvent(new CustomEvent('jbook:srs_updated', { detail: deck }));
    } catch (e) {
        console.error('Failed to save SRS deck:', e);
    }
}

/**
 * Membuat primary key konsisten untuk item SRS
 */
export function makeSRSKey(type, characterOrId) {
    const cleanType = String(type || 'item').toLowerCase().trim();
    const cleanChar = String(characterOrId || '').trim();
    return `${cleanType}:${cleanChar}`;
}

/**
 * Mengambil satu item SRS
 */
export function getSRSItem(type, characterOrId) {
    const deck = getSRSDeck();
    const key = makeSRSKey(type, characterOrId);
    return deck[key] || null;
}

/**
 * Memperbarui atau menambahkan item baru ke deck SRS dengan rating
 * @param {Object} itemData - { id, type, character, reading, meaning, level }
 * @param {number} grade - Nilai rating 0-5
 */
export function recordSRSRating(itemData, grade = 4) {
    if (!itemData || (!itemData.character && !itemData.id)) return null;

    const deck = getSRSDeck();
    const char = itemData.character || itemData.word || itemData.title || itemData.id;
    const type = itemData.type === 'bunpo' ? 'grammar' : (itemData.type || 'kanji');
    const key = makeSRSKey(type, char);

    const existing = deck[key] || {
        id: itemData.id || key,
        type,
        character: char,
        reading: itemData.reading || '',
        meaning: itemData.meaning || itemData.correct_meaning || '',
        level: itemData.level || 5,
        repetitions: 0,
        interval: 1,
        easeFactor: 2.5,
        history: [],
    };

    const sm2Result = calculateSM2(existing, grade);

    const updatedItem = {
        ...existing,
        ...sm2Result,
        character: char,
        reading: itemData.reading || existing.reading,
        meaning: itemData.meaning || itemData.correct_meaning || existing.meaning,
        level: itemData.level || existing.level,
        history: [
            ...(existing.history || []).slice(-15),
            {
                date: new Date().toISOString(),
                grade,
                interval: sm2Result.interval,
                repetitions: sm2Result.repetitions,
            },
        ],
    };

    deck[key] = updatedItem;
    saveSRSDeck(deck);
    return updatedItem;
}

/**
 * Otomatis catat attempt latihan biasa ke SRS
 * Benar -> grade 4 (Ingat)
 * Salah -> grade 1 (Lupa)
 */
export function recordPracticeAttemptSRS(attempt) {
    if (!attempt) return;
    const grade = attempt.is_correct ? 4 : 1;
    recordSRSRating(attempt, grade);
}

/**
 * Mengambil daftar kartu yang sudah jatuh tempo untuk di-review
 * @param {string} filterType - 'all' | 'kanji' | 'vocab'
 * @param {number|string|null} filterLevel - filter level JLPT (misal 5, 4, null)
 * @returns {Array<Object>}
 */
export function getDueSRSItems(filterType = 'all', filterLevel = null) {
    const deck = getSRSDeck();
    const now = new Date();

    const items = Object.values(deck).filter((item) => {
        if (!item || !item.nextReviewDate) return false;

        // Filter tipe
        if (filterType !== 'all') {
            const itemType = item.type === 'kotoba' ? 'vocab' : item.type;
            const targetType = filterType === 'kotoba' ? 'vocab' : filterType;
            if (itemType !== targetType) return false;
        }

        // Filter level
        if (filterLevel !== null && filterLevel !== undefined && filterLevel !== '') {
            if (String(item.level) !== String(filterLevel)) return false;
        }

        const reviewTime = new Date(item.nextReviewDate);
        return reviewTime <= now;
    });

    // Urutkan yang paling overdue terlebih dahulu, lalu repetisi terendah
    return items.sort((a, b) => {
        const timeDiff = new Date(a.nextReviewDate).getTime() - new Date(b.nextReviewDate).getTime();
        if (timeDiff !== 0) return timeDiff;
        return (a.repetitions || 0) - (b.repetitions || 0);
    });
}

/**
 * Statistik SRS komprehensif untuk dashboard dan progress bar
 */
export function getSRSStats() {
    const deck = getSRSDeck();
    const items = Object.values(deck);
    const now = new Date();

    let dueCount = 0;
    let learningCount = 0; // rep < 2
    let reviewingCount = 0; // rep >= 2 and interval < 21
    let masteredCount = 0; // interval >= 21
    let kanjiCount = 0;
    let vocabCount = 0;

    for (const item of items) {
        if (!item) continue;
        const isDue = new Date(item.nextReviewDate) <= now;
        if (isDue) dueCount += 1;

        if (item.type === 'kanji') kanjiCount += 1;
        else vocabCount += 1;

        if ((item.interval || 0) >= 21) {
            masteredCount += 1;
        } else if ((item.repetitions || 0) >= 2) {
            reviewingCount += 1;
        } else {
            learningCount += 1;
        }
    }

    return {
        total: items.length,
        dueCount,
        learningCount,
        reviewingCount,
        masteredCount,
        kanjiCount,
        vocabCount,
    };
}

/**
 * Mengisi deck awal jika masih kosong dari statistik kesalahan (wrong_stats) pengguna sebelumnya
 */
export function seedSRSFromAnalytics() {
    if (typeof window === 'undefined') return 0;
    try {
        const deck = getSRSDeck();
        if (Object.keys(deck).length > 0) return 0; // Sudah ada item

        const analyticsRaw = localStorage.getItem('guest_practice_analytics');
        if (!analyticsRaw) return 0;

        const analytics = JSON.parse(analyticsRaw);
        const wrongList = analytics.wrong_stats || [];
        if (!wrongList.length) return 0;

        let count = 0;
        for (const item of wrongList) {
            if (!item.character) continue;
            recordSRSRating(
                {
                    character: item.character,
                    type: item.type || 'kanji',
                    reading: item.reading || '',
                    meaning: item.meaning || '',
                    level: item.level || 5,
                },
                1 // Lupa (jadwalkan segera)
            );
            count += 1;
        }
        return count;
    } catch (e) {
        console.error('Failed to seed SRS:', e);
        return 0;
    }
}
