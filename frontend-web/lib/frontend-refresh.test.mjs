import test from 'node:test';
import assert from 'node:assert/strict';
import { isFrontendRefreshExcluded } from './frontend-refresh.mjs';

test('excludes all Kanji, Bunpo, and Kotoba route depths', () => {
    for (const pathname of [
        '/kanji',
        '/kanji/n5',
        '/kanji/n5/hi',
        '/bunpo',
        '/bunpo/add',
        '/kotoba/type/verb',
        '/admin/kanji/new',
        '/admin/bunpo/42/edit',
        '/admin/kotoba/tools',
    ]) {
        assert.equal(isFrontendRefreshExcluded(pathname), true, pathname);
    }
});

test('keeps refresh enabled for other public, dashboard, and admin routes', () => {
    for (const pathname of [
        '/',
        '/kana',
        '/practice',
        '/dashboard/review',
        '/admin',
        '/admin/users',
        '/admin/custom-modules',
    ]) {
        assert.equal(isFrontendRefreshExcluded(pathname), false, pathname);
    }
});

test('handles an unavailable pathname without excluding the refresh', () => {
    assert.equal(isFrontendRefreshExcluded(null), false);
});
