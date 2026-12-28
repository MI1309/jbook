'use client';

import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Cookies from 'js-cookie';
import {
    claimTtsPoints as claimTtsPointsRequest,
    confirmPasswordReset,
    deductTtsPoints as deductTtsPointsRequest,
    getCurrentUser,
    login as loginRequest,
    refreshToken as refreshAuthToken,
    register as registerRequest,
    requestPasswordReset,
    resetTtsSession as resetTtsSessionRequest,
    updateProfile as updateProfileRequest,
} from '@/lib/auth-api';

const AuthContext = createContext();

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
        const storedRefreshToken = Cookies.get('refresh_token');
        if (!storedRefreshToken) return null;

        try {
            const data = await refreshAuthToken(storedRefreshToken);
            setAuthCookies(data.access, data.refresh || storedRefreshToken);
            return data.access;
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
            setUser(await getCurrentUser(token));
        } catch (error) {
            if (error.status === 401) {
                // Access token expired — try to refresh silently
                const newToken = await refreshAccessToken();
                if (newToken) {
                    try {
                        setUser(await getCurrentUser(newToken));
                    } catch (retryError) {
                        console.error("Auth check retry failed", retryError);
                        if (!(retryError instanceof TypeError && (retryError.message === 'Failed to fetch' || retryError.message.includes('NetworkError')))) {
                            doLogout(false); // silent logout, no redirect
                        }
                    }
                } else {
                    doLogout(false);
                }
            } else {
                console.error("Auth check failed", error);
                // Preserve the current session when the request fails at the network layer.
                if (error instanceof TypeError && (error.message === 'Failed to fetch' || error.message.includes('NetworkError'))) {
                    return;
                }
                doLogout(false);
            }
        } finally {
            setLoading(false);
        }
    };

    const login = async (email, password) => {
        try {
            const data = await loginRequest(email, password);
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
            const data = await registerRequest(username, email, password);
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
            const data = await requestPasswordReset(email);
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
            const data = await confirmPasswordReset(uid, token, newPassword);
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

        const data = await updateProfileRequest(token, profile);
        setUser(data);
        return data;
    };

    const claimTtsPoints = async (sessionId, points) => {
        const token = Cookies.get('access_token');
        if (!token) throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');

        const data = await claimTtsPointsRequest(token, sessionId, points);
        setUser(data);
        return data;
    };

    const deductTtsPoints = async (points, reason = 'hint', sessionId) => {
        const token = Cookies.get('access_token');
        if (!token) throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');

        const data = await deductTtsPointsRequest(token, points, reason, sessionId);
        setUser(data);
        return data;
    };

    const resetTtsSession = async (sessionId) => {
        const token = Cookies.get('access_token');
        if (!token) throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');

        const data = await resetTtsSessionRequest(token, sessionId);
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
            logout, forgotPassword, resetPassword, updateProfile, claimTtsPoints, deductTtsPoints, resetTtsSession,
            authenticatedFetch,
        }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);