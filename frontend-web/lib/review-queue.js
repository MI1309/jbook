const CONTENT_TYPE = {
    kanji: 'kanji',
    kotoba: 'vocab',
    vocab: 'vocab',
    bunpo: 'grammar',
    grammar: 'grammar',
};

function localDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function getDueVocabulary(entries, today = localDateKey()) {
    return entries
        .filter((entry) => entry?.vocabulary && (!entry.next_review_date || entry.next_review_date <= today))
        .sort((left, right) => {
            if (!left.next_review_date) return right.next_review_date ? -1 : 0;
            if (!right.next_review_date) return 1;
            return left.next_review_date.localeCompare(right.next_review_date);
        });
}

export function getReviewSuggestions(mistakes, bookmarks, dueVocabulary) {
    const suggestions = new Map();
    const dueVocabularyKeys = new Set(
        dueVocabulary.map((entry) => `vocab:${entry.vocabulary.word.trim().toLocaleLowerCase()}`),
    );

    for (const mistake of mistakes) {
        const type = CONTENT_TYPE[mistake.type];
        const title = mistake.character?.trim();
        if (!type || !title) continue;

        const key = `${type}:${title.toLocaleLowerCase()}`;
        if (dueVocabularyKeys.has(key)) continue;
        const suggestion = suggestions.get(key) || {
            key,
            type,
            title,
            contentId: null,
            reasons: [],
            mistakeCount: 0,
        };
        suggestion.mistakeCount += Number(mistake.count) || 1;
        suggestion.reasons = [...new Set([...suggestion.reasons, 'Sering salah'])];
        suggestions.set(key, suggestion);
    }

    for (const bookmark of bookmarks) {
        const type = CONTENT_TYPE[bookmark.type];
        const title = bookmark.title?.trim();
        if (!type || !title) continue;

        const key = `${type}:${title.toLocaleLowerCase()}`;
        if (dueVocabularyKeys.has(key)) continue;
        const suggestion = suggestions.get(key) || {
            key,
            type,
            title,
            contentId: bookmark.content_id,
            reasons: [],
            mistakeCount: 0,
        };
        suggestion.contentId = bookmark.content_id;
        suggestion.reasons = [...new Set([...suggestion.reasons, 'Bookmark'])];
        suggestions.set(key, suggestion);
    }

    return [...suggestions.values()]
        .sort((left, right) => right.mistakeCount - left.mistakeCount || left.title.localeCompare(right.title))
        .slice(0, 8);
}

export function getTotalMistakeCount(mistakes) {
    return mistakes.reduce((total, item) => total + (Number(item.count) || 1), 0);
}
