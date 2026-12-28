import { requestJson } from '@/lib/api-client';
import { API_URL } from '@/lib/api-config';

export async function refreshToken(refresh) {
    return requestJson(`${API_URL}/auth/token/refresh`, {
        method: 'POST',
        body: JSON.stringify({ refresh }),
    });
}

export async function getCurrentUser(token) {
    return requestJson(`${API_URL}/auth/me`, { token });
}

export async function login(identifier, password) {
    const response = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
    });

    const responseText = await response.text();
    let data;
    try {
        data = JSON.parse(responseText);
    } catch {
        const responseType = response.headers.get('content-type')?.includes('text/html')
            ? 'HTML'
            : 'non-JSON';
        throw new Error(
            `Server API mengembalikan ${responseType} (HTTP ${response.status}). Periksa NEXT_PUBLIC_API_URL dan status backend.`
        );
    }

    if (!response.ok) throw new Error(data.detail || data.message || 'Login gagal.');
    return data;
}

export async function register(username, email, password) {
    return requestJson(`${API_URL}/auth/register`, {
        method: 'POST',
        body: JSON.stringify({ username, email, password }),
    });
}

export async function requestPasswordReset(email) {
    return requestJson(`${API_URL}/auth/password-reset`, {
        method: 'POST',
        body: JSON.stringify({ email }),
    });
}

export async function confirmPasswordReset(uid, token, newPassword) {
    return requestJson(`${API_URL}/auth/password-reset-confirm`, {
        method: 'POST',
        body: JSON.stringify({ uid, token, new_password: newPassword }),
    });
}

export async function updateProfile(token, profile) {
    return requestJson(`${API_URL}/auth/me/profile`, {
        method: 'PATCH',
        token,
        body: JSON.stringify(profile),
    });
}

export async function claimTtsPoints(token, sessionId, points) {
    return requestJson(`${API_URL}/auth/me/tts-points`, {
        method: 'POST',
        token,
        body: JSON.stringify({ session_id: sessionId, points }),
    });
}

export async function deductTtsPoints(token, points, reason, sessionId) {
    return requestJson(`${API_URL}/auth/me/tts-points/deduct`, {
        method: 'POST',
        token,
        body: JSON.stringify({ points, reason, session_id: sessionId || null }),
    });
}

export async function resetTtsSession(token, sessionId) {
    return requestJson(`${API_URL}/auth/me/tts-points/reset-session`, {
        method: 'POST',
        token,
        body: JSON.stringify({ session_id: sessionId }),
    });
}
