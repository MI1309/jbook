'use client';

import { useEffect, useState } from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import Cookies from 'js-cookie';
import { API_URL } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { appToast as toast } from '@/components/common/AppMessage';

export default function BookmarkButton({ type, contentId }) {
    const { user, loading: authLoading } = useAuth();
    const [bookmarked, setBookmarked] = useState(false);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!user || !contentId) {
            setBookmarked(false);
            return;
        }
        const token = Cookies.get('access_token');
        fetch(`${API_URL}/learning/bookmarks?type=${type}&content_id=${contentId}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
            .then((response) => response.ok ? response.json() : [])
            .then((items) => setBookmarked(items.length > 0))
            .catch(() => setBookmarked(false));
    }, [contentId, type, user]);

    const toggleBookmark = async () => {
        if (authLoading) return;
        if (!user) {
            toast.warning('Silakan masuk ke akun JBook terlebih dahulu untuk menyimpan materi ini ke bookmark.');
            return;
        }

        const token = Cookies.get('access_token');
        setLoading(true);
        try {
            const response = await fetch(
                bookmarked
                    ? `${API_URL}/learning/bookmarks/${type}/${contentId}`
                    : `${API_URL}/learning/bookmarks`,
                {
                    method: bookmarked ? 'DELETE' : 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    },
                    ...(!bookmarked ? { body: JSON.stringify({ type, content_id: contentId }) } : {}),
                },
            );
            if (response.status === 401) {
                throw new Error('Sesi login berakhir. Silakan masuk kembali untuk mengelola bookmark.');
            }
            if (!response.ok) {
                const errorPayload = await response.json().catch(() => null);
                const message = errorPayload?.detail || errorPayload?.message;
                throw new Error(
                    typeof message === 'string'
                        ? message
                        : 'Bookmark gagal diperbarui. Silakan coba lagi.',
                );
            }
            const result = await response.json();
            setBookmarked(result.is_bookmarked);
            toast.success(result.is_bookmarked ? 'Materi disimpan.' : 'Bookmark dihapus.');
        } catch (error) {
            toast.error(error.message || 'Gagal memperbarui bookmark.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <button
            type="button"
            onClick={toggleBookmark}
            disabled={loading || authLoading || !contentId}
            aria-pressed={user ? bookmarked : undefined}
            aria-label={
                authLoading
                    ? 'Memeriksa status akun'
                    : !user
                        ? 'Masuk untuk menyimpan bookmark'
                        : bookmarked
                            ? 'Hapus bookmark'
                            : 'Simpan bookmark'
            }
            title={
                authLoading
                    ? 'Memeriksa status akun'
                    : !user
                        ? 'Masuk ke akun JBook untuk menyimpan materi ke bookmark'
                        : bookmarked
                            ? 'Hapus bookmark'
                            : 'Simpan untuk dipelajari'
            }
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--card-bg)] text-accent-blue transition hover:bg-accent-blue/10 disabled:cursor-wait disabled:opacity-60"
        >
            {user && bookmarked ? <BookmarkCheck className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}
        </button>
    );
}