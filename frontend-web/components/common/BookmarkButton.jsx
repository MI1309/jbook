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
            if (!response.ok) throw new Error('Gagal memperbarui bookmark.');
            const result = await response.json();
            setBookmarked(result.is_bookmarked);
            toast.success(result.is_bookmarked ? 'Materi disimpan.' : 'Bookmark dihapus.');
        } catch (error) {
            toast.error(error.message || 'Gagal memperbarui bookmark.');
        } finally {
            setLoading(false);
        }
    };

    if (authLoading || !user) return null;

    return (
        <button
            type="button"
            onClick={toggleBookmark}
            disabled={loading || !contentId}
            aria-pressed={bookmarked}
            aria-label={bookmarked ? 'Hapus bookmark' : 'Simpan bookmark'}
            title={bookmarked ? 'Hapus bookmark' : 'Simpan untuk dipelajari'}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--card-bg)] text-accent-blue transition hover:bg-accent-blue/10 disabled:cursor-wait disabled:opacity-60"
        >
            {bookmarked ? <BookmarkCheck className="h-5 w-5" /> : <Bookmark className="h-5 w-5" />}
        </button>
    );
}