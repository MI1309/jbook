import assert from 'node:assert/strict';
import test from 'node:test';
import { getDueVocabulary, getReviewSuggestions, getTotalMistakeCount } from './review-queue.js';

test('due vocabulary includes new and overdue entries, ordered before future reviews', () => {
    const entries = [
        { id: 1, next_review_date: '2026-12-18', vocabulary: { word: '明日' } },
        { id: 2, next_review_date: '2026-12-16', vocabulary: { word: '昨日' } },
        { id: 3, next_review_date: null, vocabulary: { word: '新規' } },
        { id: 4, next_review_date: '2026-12-17', vocabulary: { word: '今日' } },
        { id: 5, next_review_date: null },
    ];

    assert.deepEqual(
        getDueVocabulary(entries, '2026-12-17').map((entry) => entry.id),
        [3, 2, 4],
    );
});

test('suggestions merge repeated mistakes and bookmarks while excluding due vocabulary', () => {
    const suggestions = getReviewSuggestions(
        [
            { type: 'kanji', character: '日', count: 3 },
            { type: 'kanji', character: '日', count: 2 },
            { type: 'vocab', character: '食べる', count: 4 },
        ],
        [
            { type: 'kanji', title: '日', content_id: 'kanji-id' },
            { type: 'bunpo', title: '～から', content_id: 'grammar-id' },
        ],
        [{ vocabulary: { word: '食べる' } }],
    );

    assert.equal(suggestions.length, 2);
    assert.deepEqual(suggestions[0], {
        key: 'kanji:日',
        type: 'kanji',
        title: '日',
        contentId: 'kanji-id',
        reasons: ['Sering salah', 'Bookmark'],
        mistakeCount: 5,
    });
    assert.equal(suggestions[1].type, 'grammar');
    assert.equal(suggestions[1].title, '～から');
});

test('mistake count includes weighted occurrences and treats missing counts as one', () => {
    assert.equal(getTotalMistakeCount([{ count: 4 }, {}, { count: 0 }]), 6);
});
