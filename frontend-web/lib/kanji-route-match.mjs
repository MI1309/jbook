export function findKanjiCandidate(list, levelNumber, matchers) {
    const candidates = levelNumber == null
        ? list
        : list.filter((kanji) => Number(kanji.jlpt_level) === Number(levelNumber));

    for (const matcher of matchers) {
        const match = candidates.find(matcher);
        if (match) return match;
    }

    return null;
}

export function kanjiMatchesLevel(kanji, levelNumber) {
    return levelNumber == null || Number(kanji?.jlpt_level) === Number(levelNumber);
}
