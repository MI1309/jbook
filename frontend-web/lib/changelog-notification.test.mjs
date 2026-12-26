import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchLatestChangelog } from './changelog-notification.mjs';

const fallback = {
    version: 'v1.3.0',
    title: 'Bundled release',
    description: 'Local fallback',
    date: '2026-11-27',
};

test('uses bundled changelog data when the API endpoint is missing', async () => {
    const result = await fetchLatestChangelog(
        'https://example.test/api',
        fallback,
        async () => ({ status: 404, ok: false }),
    );

    assert.deepEqual(result, { release: fallback, endpointUnavailable: true });
});

test('uses the latest published API release when available', async () => {
    const result = await fetchLatestChangelog(
        'https://example.test/api',
        fallback,
        async () => ({
            status: 200,
            ok: true,
            json: async () => [{
                version: 'v2.0.0',
                title: 'API release',
                summary: 'API summary',
                release_date: '2026-12-26',
            }],
        }),
    );

    assert.deepEqual(result, {
        release: {
            version: 'v2.0.0',
            title: 'API release',
            description: 'API summary',
            date: '2026-12-26',
        },
        endpointUnavailable: false,
    });
});

test('uses bundled data when there are no published API releases', async () => {
    const result = await fetchLatestChangelog(
        'https://example.test/api',
        fallback,
        async () => ({ status: 200, ok: true, json: async () => [] }),
    );

    assert.deepEqual(result, { release: fallback, endpointUnavailable: false });
});

test('surfaces unexpected response errors', async () => {
    await assert.rejects(
        fetchLatestChangelog(
            'https://example.test/api',
            fallback,
            async () => ({ status: 500, ok: false }),
        ),
        /Changelog request failed \(500\)/,
    );
});

test('rejects an invalid changelog payload', async () => {
    await assert.rejects(
        fetchLatestChangelog(
            'https://example.test/api',
            fallback,
            async () => ({ status: 200, ok: true, json: async () => ({ version: 'v2.0.0' }) }),
        ),
        /Invalid changelog response/,
    );
});
