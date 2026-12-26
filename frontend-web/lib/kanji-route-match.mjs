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

export async function findKanjiInLevelPages(fetchPage, levelNumber, matchers) {
    let page = 1;
    let pageCount = 1;

    while (page <= pageCount) {
        const result = await fetchPage(page);
        const match = findKanjiCandidate(result.items || [], levelNumber, matchers);
        if (match) return match;

        const reportedPageCount = Number(result.pages);
        if (Number.isInteger(reportedPageCount) && reportedPageCount > pageCount) {
            pageCount = reportedPageCount;
        }
        page += 1;
    }

    return null;
}
