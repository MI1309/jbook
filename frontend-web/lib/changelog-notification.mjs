export async function fetchLatestChangelog(apiUrl, fallbackRelease, fetchImpl = fetch) {
    const response = await fetchImpl(`${apiUrl}/content/changelog`, { cache: 'no-store' });
    if (response.status === 404) {
        return { release: fallbackRelease, endpointUnavailable: true };
    }
    if (!response.ok) {
        throw new Error(`Changelog request failed (${response.status})`);
    }

    const releases = await response.json();
    if (!Array.isArray(releases)) {
        throw new Error('Invalid changelog response');
    }

    const latest = releases[0];
    if (!latest) {
        return { release: fallbackRelease, endpointUnavailable: false };
    }

    return {
        release: {
            version: latest.version,
            title: latest.title,
            description: latest.summary,
            date: latest.release_date,
        },
        endpointUnavailable: false,
    };
}
