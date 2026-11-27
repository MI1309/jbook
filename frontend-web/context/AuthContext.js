'use client';

import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Cookies from 'js-cookie';

const AuthContext = createContext();

const getBaseUrl = () => {
    if (typeof window === 'undefined') {
        return (process.env.INTERNAL_API_URL || process.env.API_PROXY_TARGET || 'https://japan.pythonanywhere.com/api').replace(/\/$/, '');
    }
    return (process.env.NEXT_PUBLIC_API_URL || 'https://japan.pythonanywhere.com/api').replace(/\/$/, '');
};
const base_url = getBaseUrl();
const API_URL = base_url.endsWith('/') ? base_url.slice(0, -1) : base_url;

// Keep auth cookies aligned with the backend's 30-day refresh token lifetime.
const COOKIE_EXPIRES_DAYS = Number(process.env.NEXT_PUBLIC_COOKIE_DAYS || 30);

const cookieOptions = {
    expires: COOKIE_EXPIRES_DAYS,
    sameSite: 'Lax',
    secure: process.env.NODE_ENV === 'production',
};

function setAuthCookies(access, refresh) {
    Cookies.set('access_token', access, cookieOptions);
    Cookies.set('refresh_token', refresh, cookieOptions);
}

function clearAuthCookies() {
    Cookies.remove('access_token');
    Cookies.remove('refresh_token');
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const router = useRouter();

    useEffect(() => {
        // Cleanup old localStorage tokens (migration from old system)
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('guest_practice_session');
        checkUser();
    }, []);

    /**
     * Try to refresh the access token using the refresh token.
     * Returns new access token string or null if failed.
     */
    const refreshAccessToken = useCallback(async () => {
        const refreshToken = Cookies.get('refresh_token');
        if (!refreshToken) return null;

        try {
            const res = await fetch(`${API_URL}/auth/token/refresh`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refresh: refreshToken }),
            });

            if (res.ok) {
                const data = await res.json();
                setAuthCookies(data.access, data.refresh || refreshToken);
                return data.access;
            }
        } catch (error) {
            console.error("Token refresh failed", error);
        }
        return null;
    }, []);

    const authenticatedFetch = useCallback(async (url, options = {}) => {
        const sendRequest = (token) => {
            const headers = new Headers(options.headers || {});
            if (token) headers.set('Authorization', `Bearer ${token}`);
            return fetch(url, { ...options, headers });
        };

        const response = await sendRequest(Cookies.get('access_token'));
        if (response.status !== 401) return response;

        const refreshedToken = await refreshAccessToken();
        return refreshedToken ? sendRequest(refreshedToken) : response;
    }, [refreshAccessToken]);

    /**
     * Check current session. If access token expired but refresh token valid,
     * silently refresh and keep user logged in.
     */
    const checkUser = async () => {
        const token = Cookies.get('access_token');

        if (!token) {
            // No access token — try refresh token to restore session
            const refreshToken = Cookies.get('refresh_token');
            if (refreshToken) {
                const newToken = await refreshAccessToken();
                if (newToken) {
                    await fetchUserWithToken(newToken);
                    return;
                }
            }
            setLoading(false);
            return;
        }

        await fetchUserWithToken(token);
    };

    const fetchUserWithToken = async (token) => {
        try {
            const res = await fetch(`${API_URL}/auth/me`, {
                headers: { 'Authorization': `Bearer ${token}` },
            });

            if (res.ok) {
                const userData = await res.json();
                setUser(userData);
            } else if (res.status === 401) {
                // Access token expired — try to refresh silently
                const newToken = await refreshAccessToken();
                if (newToken) {
                    const retryRes = await fetch(`${API_URL}/auth/me`, {
                        headers: { 'Authorization': `Bearer ${newToken}` },
                    });
                    if (retryRes.ok) {
                        setUser(await retryRes.json());
                    } else {
                        doLogout(false); // silent logout, no redirect
                    }
                } else {
                    doLogout(false);
                }
            } else {
                doLogout(false);
            }
        } catch (error) {
            console.error("Auth check failed", error);
            // Preserve the current session when the request fails at the network layer.
            if (error instanceof TypeError && (error.message === 'Failed to fetch' || error.message.includes('NetworkError'))) {
                return;
            }
            doLogout(false);
        } finally {
            setLoading(false);
        }
    };

    const login = async (email, password) => {
        try {
            const res = await fetch(`${API_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ identifier: email, password }),
            });

            const responseText = await res.text();
            let data;
            try {
                data = JSON.parse(responseText);
            } catch {
                const responseType = res.headers.get('content-type')?.includes('text/html')
                    ? 'HTML'
                    : 'non-JSON';
                throw new Error(
                    `Server API mengembalikan ${responseType} (HTTP ${res.status}). Periksa NEXT_PUBLIC_API_URL dan status backend.`
                );
            }
            if (!res.ok) throw new Error(data.detail || data.message || 'Login gagal.');

            setAuthCookies(data.access, data.refresh);
            setUser(data.user);
            router.push('/');
            return { success: true };
        } catch (error) {
            console.error("Login error:", error);
            const message = error.message === 'Failed to fetch' 
                ? 'Koneksi gagal. Mohon periksa internet Anda.' 
                : error.message;
            return { success: false, error: message };
        }
    };

    const register = async (username, email, password) => {
        try {
            const res = await fetch(`${API_URL}/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, email, password }),
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.detail || data.message || 'Pendaftaran gagal.');

            setAuthCookies(data.access, data.refresh);
            setUser(data.user);
            router.push('/');
            return { success: true };
        } catch (error) {
            console.error("Registration error:", error);
            const message = error.message === 'Failed to fetch' 
                ? 'Koneksi gagal. Mohon periksa internet Anda.' 
                : error.message;
            return { success: false, error: message };
        }
    };

    const forgotPassword = async (email) => {
        try {
            const res = await fetch(`${API_URL}/auth/password-reset`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email }),
            });
            const responseText = await res.text();
            let data;
            try {
                data = JSON.parse(responseText);
            } catch {
                throw new Error(`Server gagal memproses reset password (HTTP ${res.status}). Periksa error log backend.`);
            }
            if (!res.ok) throw new Error(data.detail || data.message || 'Gagal meminta reset password.');
            return {
                success: true,
                account_exists: data.account_exists,
                email_sent: data.email_sent,
                message: data.message,
                reset_link: data.reset_link,
            };
        } catch (error) {
            console.error("Forgot password error:", error);
            const message = error.message === 'Failed to fetch' 
                ? 'Koneksi gagal. Mohon periksa internet Anda.' 
                : error.message;
            return { success: false, error: message };
        }
    };

    const resetPassword = async (uid, token, newPassword) => {
        try {
            const res = await fetch(`${API_URL}/auth/password-reset-confirm`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ uid, token, new_password: newPassword }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || data.detail || 'Reset password gagal.');
            return { success: true, message: data.message };
        } catch (error) {
            console.error("Reset password error:", error);
            const message = error.message === 'Failed to fetch' 
                ? 'Koneksi gagal. Mohon periksa internet Anda.' 
                : error.message;
            return { success: false, error: message };
        }
    };

    const updateProfile = async (profile) => {
        const token = Cookies.get('access_token');
        if (!token) throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');

        const res = await fetch(`${API_URL}/auth/me/profile`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify(profile),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || data.message || 'Gagal memperbarui profil.');

        setUser(data);
        return data;
    };

    const claimTtsPoints = async (sessionId, points) => {
        const token = Cookies.get('access_token');
        if (!token) throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');

        const res = await fetch(`${API_URL}/auth/me/tts-points`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify({ session_id: sessionId, points }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || data.message || 'Gagal menyimpan poin TTS.');

        setUser(data);
        return data;
    };

    const deductTtsPoints = async (points, reason = 'hint') => {
        const token = Cookies.get('access_token');
        if (!token) throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');

        const res = await fetch(`${API_URL}/auth/me/tts-points/deduct`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
            },
            body: JSON.stringify({ points, reason }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.detail || data.message || 'Gagal menggunakan poin TTS.');

        setUser(data);
        return data;
    };

    // Internal logout — redirect is optional
    const doLogout = (redirect = true) => {
        clearAuthCookies();
        localStorage.removeItem('guest_practice_session');
        window.dispatchEvent(new Event('auth:logout'));
        setUser(null);
        if (redirect) router.push('/login');
    };

    // Public logout (called by UI)
    const logout = () => doLogout(true);

    return (
        <AuthContext.Provider value={{
            user, loading,
            login, register,
            logout, forgotPassword, resetPassword, updateProfile, claimTtsPoints, deductTtsPoints,
            authenticatedFetch,
        }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);