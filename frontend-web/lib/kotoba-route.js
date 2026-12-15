import { toHiragana, toRomaji } from 'wanakana';
import { API_URL, getVocabDetail, getVocabList } from '@/lib/api';

function normalizeAscii(value) {
    return String(value || '')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

export function getKotobaLevelSlug(vocab) {
    const raw = vocab?.jlpt_level ?? vocab?.level;
    const level = String(raw || '').trim().toLowerCase();
    if (level.startsWith('n')) return level;
    const number = Number(level);
    return number >= 1 && number <= 5 ? `n${number}` : 'n5';
}

export function getKotobaReadingSlug(vocab) {
    const reading = String(vocab?.reading || '').trim();
    if (reading) {
        const romaji = toRomaji(reading);
        const ascii = normalizeAscii(romaji);
        if (ascii) return ascii;
    }

    const word = String(vocab?.word || '').trim();
    if (word) {
        const kanaWord = toHiragana(word);
        const romaji = toRomaji(kanaWord);
        const ascii = normalizeAscii(romaji);
        if (ascii) return ascii;
    }

    return normalizeAscii(vocab?.meaning) || 'kotoba';
}

export function getKotobaSlug(vocab) {
    return getKotobaReadingSlug(vocab);
}

export function getKotobaHref(vocab) {
    return `/kotoba/${getKotobaLevelSlug(vocab)}/${encodeURIComponent(getKotobaSlug(vocab))}`;
}

export const isDatabaseId = (value) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
    || /^[0-9a-f]{32}$/i.test(value);

export async function findKotoba(routeValue, levelNumber = null) {
    if (!routeValue) return null;
    const decoded = decodeURIComponent(String(routeValue).trim());

    if (isDatabaseId(decoded)) return getVocabDetail(decoded);

    let candidates = [];
    try {
        const searchTerms = [decoded, decoded.split('-')[0], toHiragana(decoded.replace(/-/g, ''))].filter(Boolean);
        for (const searchTerm of searchTerms) {
            const result = await getVocabList({
                search: searchTerm,
                level: levelNumber || undefined,
                limit: 300,
                page: 1,
            });
            candidates = result?.items || [];
            if (candidates.length) break;
        }
    } catch (error) {
        console.warn('[kotoba-route] List lookup failed:', error);
    }

    const scoped = levelNumber
        ? candidates.filter((vocab) => Number(vocab.jlpt_level) === Number(levelNumber))
        : candidates;
    const pool = scoped.length ? scoped : candidates;

    const match = pool.find((vocab) => getKotobaSlug(vocab) === decoded)
        || pool.find((vocab) => getKotobaReadingSlug(vocab) === decoded)
        || pool.find((vocab) => vocab.word === decoded)
        || pool.find((vocab) => String(vocab.reading || '').replace(/\s/g, '') === decoded)
        || null;

    return match ? (await getVocabDetail(match.id)) || match : null;
}
