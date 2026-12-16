'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bookmark, BookmarkX, BookOpen } from 'lucide-react';
import Cookies from 'js-cookie';
import { API_URL } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { appToast as toast } from '@/components/common/AppMessage';
import KanjiDetailModal from '@/components/kanji/KanjiDetailModal';
import KotobaDetailModal from '@/components/kotoba/KotobaDetailModal';
import BunpoDetailModal from '@/components/bunpo/BunpoDetailModal';

const filters = [
    { value: 'all', label: 'Semua' },
    { value: 'kanji', label: 'Kanji' },
    { value: 'kotoba', label: 'Kotoba' },
    { value: 'bunpo', label: 'Bunpo' },
];

const typeLabels = { kanji: 'Kanji', kotoba: 'Kotoba', bunpo: 'Bunpo' };

export default function BookmarksPage() {
    const { user } = useAuth();
    const { theme, mounted } = useTheme();
    const [items, setItems] = useState([]);
    const [filter, setFilter] = useState('all');
    const [detail, setDetail] = useState(null);
    const [loading, setLoading] = useState(true);
    const [removingId, setRemovingId] = useState(null);
    const isDark = mounted && theme === 'dark';

    const loadBookmarks = useCallback(async () => {
        const token = Cookies.get('access_token');
        try {
            const response = await fetch(`${API_URL}/learning/bookmarks`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                cache: 'no-store',
            });
            if (!response.ok) throw new Error('Bookmark gagal dimuat.');
            setItems(await response.json());
        } catch (error) {
            toast.error(error.message || 'Bookmark gagal dimuat.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (user) loadBookmarks();
    }, [loadBookmarks, user]);

    const removeBookmark = async (item) => {
        const token = Cookies.get('access_token');
        setRemovingId(item.content_id);
        try {
            const response = await fetch(
                `${API_URL}/learning/bookmarks/${item.type}/${item.content_id}`,
                { method: 'DELETE', headers: token ? { Authorization: `Bearer ${token}` } : {} },
            );
            if (!response.ok) throw new Error('Bookmark gagal dihapus.');
            setItems((current) => current.filter((entry) => entry.content_id !== item.content_id || entry.type !== item.type));
            toast.success('Bookmark dihapus.');
        } catch (error) {
            toast.error(error.message || 'Bookmark gagal dihapus.');
        } finally {
            setRemovingId(null);
        }
    };

    const visibleItems = filter === 'all' ? items : items.filter((item) => item.type === filter);
    const surface = isDark ? 'border-gray-800 bg-[#111113]' : 'border-gray-200 bg-white';
    const primaryText = isDark ? 'text-white' : 'text-gray-900';
    const secondaryText = isDark ? 'text-gray-400' : 'text-gray-600';

    return (
        <section className="space-y-6">
            <header className="flex flex-col gap-4 border-b border-[var(--border-color)] pb-5 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <div className={`mb-2 flex items-center gap-2 text-sm font-bold ${secondaryText}`}>
                        <Bookmark className="h-4 w-4" /> Materi tersimpan
                    </div>
                    <h2 className={`text-2xl font-black ${primaryText}`}>Bookmark Belajar</h2>
                    <p className={`mt-1 text-sm ${secondaryText}`}>{items.length} materi tersimpan</p>
                </div>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Filter jenis bookmark">
                    {filters.map((item) => (
                        <button
                            key={item.value}
                            type="button"
                            onClick={() => setFilter(item.value)}
                            aria-pressed={filter === item.value}
                            className={`min-h-10 rounded-lg px-3 text-sm font-bold transition ${filter === item.value
                                ? 'bg-accent-blue text-white'
                                : isDark ? 'bg-white/5 text-gray-300 hover:bg-white/10' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
            </header>

            {loading ? (
                <p className={`py-12 text-center text-sm ${secondaryText}`}>Memuat bookmark...</p>
            ) : visibleItems.length === 0 ? (
                <div className={`border-y py-16 text-center ${surface}`}>
                    <Bookmark className={`mx-auto mb-3 h-8 w-8 ${secondaryText}`} />
                    <p className={`font-bold ${primaryText}`}>{filter === 'all' ? 'Belum ada materi tersimpan' : `Belum ada bookmark ${typeLabels[filter]}`}</p>
                    <p className={`mt-1 text-sm ${secondaryText}`}>Simpan materi dari halaman detail untuk dipelajari lagi di sini.</p>
                </div>
            ) : (
                <ul className="divide-y divide-[var(--border-color)]">
                    {visibleItems.map((item) => (
                        <li key={`${item.type}-${item.content_id}`} className="flex min-w-0 items-center gap-3 py-4 sm:gap-4">
                            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border ${surface} ${primaryText}`} aria-hidden="true">
                                {item.type === 'kanji' ? <span className="font-japanese text-xl font-black">{item.title}</span> : <BookOpen className="h-5 w-5" />}
                            </div>
                            <button
                                type="button"
                                onClick={() => setDetail(item)}
                                className="min-w-0 flex-1 text-left"
                            >
                                <span className={`block truncate font-bold ${primaryText}`}>{item.title}</span>
                                <span className={`mt-0.5 block truncate text-sm ${secondaryText}`}>{item.meaning}</span>
                                <span className={`mt-1 block text-xs font-semibold ${secondaryText}`}>{typeLabels[item.type]} · JLPT N{item.jlpt_level}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => removeBookmark(item)}
                                disabled={removingId === item.content_id}
                                aria-label={`Hapus bookmark ${item.title}`}
                                title="Hapus bookmark"
                                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition disabled:opacity-50 ${isDark ? 'border-gray-700 text-gray-300 hover:bg-red-950/40 hover:text-red-300' : 'border-gray-200 text-gray-600 hover:bg-red-50 hover:text-red-700'}`}
                            >
                                <BookmarkX className="h-4 w-4" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            {detail?.type === 'kanji' && <KanjiDetailModal id={detail.content_id} onClose={() => setDetail(null)} />}
            {detail?.type === 'kotoba' && <KotobaDetailModal id={detail.content_id} onClose={() => setDetail(null)} />}
            {detail?.type === 'bunpo' && <BunpoDetailModal id={detail.content_id} onClose={() => setDetail(null)} />}
        </section>
    );
}