import test from 'node:test';
import assert from 'node:assert/strict';
import { findKanjiCandidate, kanjiMatchesLevel } from './kanji-route-match.mjs';

const n1 = { character: '與', jlpt_level: 1, slug: 'ata-eru' };
const n3 = { character: '与', jlpt_level: 3, slug: 'ata-eru' };
const sameSlug = (kanji) => kanji.slug === 'ata-eru';

test('resolves a colliding slug only within the requested JLPT level', () => {
    assert.equal(findKanjiCandidate([n1, n3], 3, [sameSlug]), n3);
});

test('does not fall back to another level when the requested level has no match', () => {
    assert.equal(findKanjiCandidate([n1], 3, [sameSlug]), null);
});

test('keeps unscoped legacy lookup behavior', () => {
    assert.equal(findKanjiCandidate([n1, n3], null, [sameSlug]), n1);
});

test('rejects a detail response whose level differs from the route level', () => {
    assert.equal(kanjiMatchesLevel(n1, 3), false);
    assert.equal(kanjiMatchesLevel(n3, 3), true);
    assert.equal(kanjiMatchesLevel(null, 3), false);
});
