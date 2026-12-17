import { API_URL } from '@/lib/api-config';

export async function requestJson(url, options = {}, fetcher = fetch) {
    const { token, ...fetchOptions } = options;
    const headers = new Headers(fetchOptions.headers || {});
    const isFormData = typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData;

    headers.set('Accept', 'application/json');
    if (fetchOptions.body && !isFormData && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const targetUrl = /^https?:\/\//i.test(url) ? url : `${API_URL}${url}`;
    const response = await fetcher(targetUrl, { ...fetchOptions, headers });

    if (!response.ok) {
        const responseText = await response.text();
        let detail = responseText || response.statusText;
        try {
            const data = JSON.parse(responseText);
            const rawDetail = data.detail || data.message || data;
            detail = typeof rawDetail === 'object' ? JSON.stringify(rawDetail) : String(rawDetail);
        } catch {
            // Keep the response body as the error detail when it is not JSON.
        }

        const error = new Error(detail || `Request gagal (HTTP ${response.status}).`);
        error.status = response.status;
        error.detail = detail;
        throw error;
    }

    if (response.status === 204) return null;

    const responseText = await response.text();
    if (!responseText) return null;

    try {
        return JSON.parse(responseText);
    } catch {
        throw new Error(`Server mengembalikan response JSON tidak valid (HTTP ${response.status}).`);
    }
}
