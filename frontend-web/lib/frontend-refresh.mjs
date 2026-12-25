const excludedPageRoots = new Set(['kanji', 'bunpo', 'kotoba']);

export function isFrontendRefreshExcluded(pathname = '') {
    const segments = String(pathname ?? '').split('/').filter(Boolean);
    const pageRoot = segments[0] === 'admin' ? segments[1] : segments[0];

    return excludedPageRoots.has(pageRoot);
}
