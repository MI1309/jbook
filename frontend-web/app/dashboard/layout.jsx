'use client';

import { useEffect, useRef, useState } from 'react';
import {
    AudioLines,
    ArrowLeft,
    Bookmark,
    BookOpen,
    Database,
    History,
    LayoutDashboard,
    Menu,
    RotateCcw,
    TriangleAlert,
    X,
} from 'lucide-react';
import Image from 'next/image';
import { useAuth } from '@/context/AuthContext';
import { useFurigana } from '@/context/FuriganaContext';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';

const navigationGroups = [
    {
        label: 'Belajar',
        items: [
            { name: 'Ringkasan', path: '/dashboard', icon: LayoutDashboard },
            { name: 'Review Hari Ini', path: '/dashboard/review', icon: RotateCcw },
        ],
    },
    {
        label: 'Progres & catatan',
        items: [
            { name: 'Progres JLPT', path: '/dashboard/levels', icon: BookOpen },
            { name: 'Analisis Dikte', path: '/dashboard/kakitori', icon: AudioLines },
            { name: 'Daftar Kesalahan', path: '/dashboard/mistakes', icon: TriangleAlert },
            { name: 'Bookmark', path: '/dashboard/bookmarks', icon: Bookmark },
            { name: 'Riwayat', path: '/dashboard/history', icon: History },
        ],
    },
    {
        label: 'Pengelolaan',
        items: [
            { name: 'Manajemen Data', path: '/dashboard/data', icon: Database },
        ],
    },
];

function FuriganaToggle({ showFurigana, toggleFurigana }) {
    return (
        <button
            type="button"
            onClick={toggleFurigana}
            aria-pressed={showFurigana}
            className="dashboard-furigana-toggle"
        >
            <span className="dashboard-furigana-glyph font-japanese" aria-hidden="true">振</span>
            <span>Furigana <strong>{showFurigana ? 'ON' : 'OFF'}</strong></span>
        </button>
    );
}

function DashboardNavigation({ pathname, user, onNavigate }) {
    return (
        <nav aria-label="Navigasi dashboard" className="dashboard-navigation">
            {navigationGroups.map(({ label, items }) => (
                <div key={label} className="dashboard-sidebar-group">
                    <p className="dashboard-sidebar-label">{label}</p>
                    <div className="dashboard-sidebar-nav">
                        {items.map(({ name, path, icon: Icon }) => {
                            const isActive = path === '/dashboard'
                                ? pathname === path
                                : pathname === path || pathname.startsWith(`${path}/`);
                            const isDataAccessDisabled = path === '/dashboard/data' && !user;

                            if (isDataAccessDisabled) {
                                return (
                                    <span
                                        key={path}
                                        aria-disabled="true"
                                        className="dashboard-sidebar-link is-disabled"
                                        title="Login untuk mengelola data"
                                    >
                                        <Icon aria-hidden="true" />
                                        <span>{name}</span>
                                    </span>
                                );
                            }

                            return (
                                <Link
                                    key={path}
                                    href={path}
                                    onClick={onNavigate}
                                    aria-current={isActive ? 'page' : undefined}
                                    className={`dashboard-sidebar-link${isActive ? ' is-active' : ''}`}
                                >
                                    <Icon aria-hidden="true" />
                                    <span>{name}</span>
                                </Link>
                            );
                        })}
                    </div>
                </div>
            ))}
        </nav>
    );
}

function DashboardProfileLink({ user, onNavigate }) {
    const displayName = user.display_name || user.username;

    return (
        <Link href="/profile" onClick={onNavigate} className="dashboard-profile" aria-label={`Profil akun ${displayName}`}>
            <span className="dashboard-profile-avatar" aria-hidden="true">
                {user.profile_image ? (
                    <Image
                        src={user.profile_image}
                        alt=""
                        fill
                        sizes="36px"
                        unoptimized
                        className="object-cover"
                    />
                ) : (
                    displayName?.charAt(0)?.toUpperCase() || 'J'
                )}
            </span>
            <span className="dashboard-profile-copy">
                <strong>{displayName}</strong>
                <small>Profil akun</small>
            </span>
        </Link>
    );
}

export default function DashboardLayout({ children }) {
    const { user, loading } = useAuth();
    const { showFurigana, toggleFurigana } = useFurigana();
    const pathname = usePathname();
    const router = useRouter();
    const [mobileNavOpen, setMobileNavOpen] = useState(false);
    const closeButtonRef = useRef(null);

    useEffect(() => {
        if (!loading && !user) {
            router.replace('/');
        }
    }, [loading, user, router]);

    useEffect(() => {
        if (!mobileNavOpen) return undefined;

        const previousOverflow = document.body.style.overflow;
        const previousFocus = document.activeElement;
        document.body.style.overflow = 'hidden';
        closeButtonRef.current?.focus();

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                setMobileNavOpen(false);
                return;
            }

            if (event.key !== 'Tab') return;
            const dialog = closeButtonRef.current?.closest('[role="dialog"]');
            const focusable = dialog?.querySelectorAll('a[href], button:not(:disabled)') ?? [];
            const first = focusable[0];
            const last = focusable[focusable.length - 1];

            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first?.focus();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener('keydown', handleKeyDown);
            if (previousFocus instanceof HTMLElement) previousFocus.focus();
        };
    }, [mobileNavOpen]);

    if (loading || !user) {
        return (
            <div className="dashboard-shell dashboard-auth-loading" aria-label="Memuat dashboard">
                <div className="dashboard-loading-card">
                    <span className="dashboard-skeleton h-10 w-10 rounded-full" />
                    <span className="dashboard-skeleton h-4 w-40 rounded-[var(--radius-md)]" />
                    <span className="dashboard-skeleton h-3 w-64 max-w-full rounded-[var(--radius-md)]" />
                </div>
            </div>
        );
    }

    const openMobileNav = () => setMobileNavOpen(true);
    const closeMobileNav = () => setMobileNavOpen(false);

    return (
        <div className="dashboard-shell">
            <div className="dashboard-mobile-header">
                <button
                    type="button"
                    onClick={openMobileNav}
                    aria-label="Buka navigasi dashboard"
                    aria-expanded={mobileNavOpen}
                    aria-haspopup="dialog"
                    className="dashboard-icon-button"
                >
                    <Menu aria-hidden="true" />
                </button>
                <div className="dashboard-mobile-brand">
                    <span className="dashboard-brand-mark" aria-hidden="true">J</span>
                    <span>JBook <span className="dashboard-mobile-context">/ Dashboard</span></span>
                </div>
                <Link href="/" className="dashboard-mobile-exit" aria-label="Buka menu belajar utama" title="Menu belajar utama">
                    <ArrowLeft aria-hidden="true" />
                </Link>
                <FuriganaToggle showFurigana={showFurigana} toggleFurigana={toggleFurigana} />
            </div>

            <div className="dashboard-layout-grid">
                <aside className="dashboard-sidebar" aria-label="Dashboard">
                    <Link href="/dashboard" className="dashboard-brand">
                        <span className="dashboard-brand-mark" aria-hidden="true">J</span>
                        <span>
                            <strong>JBook</strong>
                            <small>Ruang belajar</small>
                        </span>
                    </Link>

                    <DashboardNavigation pathname={pathname} user={user} />

                    <div className="dashboard-sidebar-footer">
                        <FuriganaToggle showFurigana={showFurigana} toggleFurigana={toggleFurigana} />
                        <DashboardProfileLink user={user} />
                        <Link href="/" className="dashboard-exit-link">
                            <ArrowLeft aria-hidden="true" />
                            <span>Menu belajar utama</span>
                        </Link>
                    </div>
                </aside>

                <main className="dashboard-main" id="dashboard-main">
                    <header className="dashboard-page-heading">
                        <div>
                            <h1 className="dashboard-page-title">Ruang belajar</h1>
                            <p className="dashboard-heading-support">Progres, review, dan aktivitas belajar bahasa Jepangmu.</p>
                        </div>
                        <span className="dashboard-plan-badge">Target JLPT N{user.level_target || 5}</span>
                    </header>
                    <div className="dashboard-main-content">{children}</div>
                </main>
            </div>

            <div
                className={`dashboard-drawer${mobileNavOpen ? ' is-open' : ''}`}
                aria-hidden={!mobileNavOpen}
            >
                <button
                    type="button"
                    className="dashboard-drawer-backdrop"
                    onClick={closeMobileNav}
                    aria-label="Tutup navigasi dashboard"
                    tabIndex={mobileNavOpen ? 0 : -1}
                />
                <section
                    role="dialog"
                    aria-modal="true"
                    aria-label="Navigasi dashboard"
                    className="dashboard-drawer-panel"
                >
                    <div className="dashboard-drawer-heading">
                        <Link href="/dashboard" className="dashboard-brand" onClick={closeMobileNav}>
                            <span className="dashboard-brand-mark" aria-hidden="true">J</span>
                            <span>
                                <strong>JBook</strong>
                                <small>Ruang belajar</small>
                            </span>
                        </Link>
                        <button
                            ref={closeButtonRef}
                            type="button"
                            onClick={closeMobileNav}
                            aria-label="Tutup navigasi dashboard"
                            className="dashboard-icon-button"
                            tabIndex={mobileNavOpen ? 0 : -1}
                        >
                            <X aria-hidden="true" />
                        </button>
                    </div>
                    <DashboardNavigation pathname={pathname} user={user} onNavigate={closeMobileNav} />
                    <div className="dashboard-drawer-footer">
                        <DashboardProfileLink user={user} onNavigate={closeMobileNav} />
                        <Link href="/" className="dashboard-exit-link" onClick={closeMobileNav} tabIndex={mobileNavOpen ? 0 : -1}>
                            <ArrowLeft aria-hidden="true" />
                            <span>Menu belajar utama</span>
                        </Link>
                    </div>
                </section>
            </div>
        </div>
    );
}
