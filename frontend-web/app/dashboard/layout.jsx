'use client';

import { useEffect } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useFurigana } from '@/context/FuriganaContext';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';

export default function DashboardLayout({ children }) {
    const { theme, mounted } = useTheme();
    const { user, loading } = useAuth();
    const { showFurigana, toggleFurigana } = useFurigana();
    const pathname = usePathname();
    const router = useRouter();

    useEffect(() => {
        if (!loading && !user) {
            router.replace('/');
        }
    }, [loading, user, router]);

    if (loading || !user) {
        return (
            <div className={`flex items-center justify-center min-h-[50vh] ${!mounted ? 'bg-white' : (theme === 'dark' ? 'bg-black' : 'bg-white')}`}>
                <svg className="animate-spin h-10 w-10 text-blue-600" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                </svg>
            </div>
        );
    }

    const tc = (dark, light) => !mounted ? light : (theme === 'dark' ? dark : light);
    const textPrimary = tc('text-white', 'text-gray-900');
    const textSecondary = tc('text-gray-400', 'text-gray-600');
    const borderStyle = tc('border-blue-900/20', 'border-gray-100');

    const navigationItems = [
        { name: 'Ringkasan', path: '/dashboard' },
        { name: 'Review Hari Ini', path: '/dashboard/review' },
        { name: 'Analisis Dikte', path: '/dashboard/kakitori' },
        { name: 'Daftar Kesalahan', path: '/dashboard/mistakes' },
        { name: 'Bookmark', path: '/dashboard/bookmarks' },
        { name: 'Riwayat', path: '/dashboard/history' },
        { name: 'Manajemen Data', path: '/dashboard/data' },
    ];

    return (
        <div className="container mx-auto px-4 py-8 max-w-5xl">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
                <div>
                    <h1 className={`text-3xl font-black mb-2 transition-colors ${textPrimary}`}>Dashboard</h1>
                    <p className={`transition-colors ${textSecondary}`}>
                        Statistik, analisis, dan manajemen data dari latihan kamu.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={toggleFurigana}
                    aria-pressed={showFurigana}
                    aria-label={`Furigana: ${showFurigana ? 'ON' : 'OFF'}`}
                    title={`Furigana: ${showFurigana ? 'Tampil (Klik untuk sembunyikan)' : 'Tersembunyi (Klik untuk tampilkan)'}`}
                    className={`self-start sm:self-auto inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl border-2 text-xs font-black transition-all ${
                        showFurigana
                            ? tc(
                                  'bg-blue-600/15 border-blue-500/40 text-blue-300 hover:bg-blue-600/25',
                                  'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100'
                              )
                            : tc(
                                  'bg-amber-500/10 border-amber-500/30 text-amber-400 hover:bg-amber-500/20',
                                  'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                              )
                    }`}
                >
                    <span className="font-japanese text-base leading-none font-black" aria-hidden="true">振</span>
                    <span>Furigana: {showFurigana ? 'ON' : 'OFF'}</span>
                </button>
            </div>

            {/* Sub-navigation Tabs */}
            <nav aria-label="Navigasi dashboard" className={`-mx-4 mb-8 overflow-x-auto border-b-2 px-4 transition-colors sm:mx-0 sm:overflow-visible sm:px-0 ${borderStyle}`}>
                <div className="flex w-max min-w-full gap-2 pb-4 sm:w-auto sm:flex-wrap">
                {navigationItems.map((item) => {
                    const isActive = pathname === item.path;
                    const isDataAccessDisabled = item.path === '/dashboard/data' && !user;

                    if (isDataAccessDisabled) {
                        return (
                            <button
                                key={item.path}
                                type="button"
                                disabled
                                aria-disabled="true"
                                aria-label="Login untuk mengelola data"
                                title="Login untuk mengelola data"
                                className={`min-h-11 shrink-0 cursor-not-allowed rounded-xl px-4 py-2 text-sm font-black transition-all opacity-60 ${
                                    isActive
                                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20 scale-[1.02]'
                                        : tc(
                                              'bg-black/40 text-gray-400',
                                              'bg-gray-100 text-gray-600'
                                          )
                                }`}
                            >
                                {item.name}
                            </button>
                        );
                    }

                    return (
                        <Link
                            key={item.path}
                            href={item.path}
                            aria-current={isActive ? 'page' : undefined}
                            className={`min-h-11 shrink-0 rounded-xl px-4 py-2 text-sm font-black transition-all ${
                                isActive
                                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20 scale-[1.02]'
                                    : tc(
                                          'bg-black/40 text-gray-400 hover:text-white hover:bg-black/60',
                                          'bg-gray-100 text-gray-600 hover:text-gray-900 hover:bg-gray-200'
                                      )
                            }`}
                        >
                            {item.name}
                        </Link>
                    );
                })}
                </div>
            </nav>

            {/* Main Content Area */}
            <div>{children}</div>
        </div>
    );
}
