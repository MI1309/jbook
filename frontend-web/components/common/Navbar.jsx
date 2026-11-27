'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { usePractice } from '@/context/PracticeContext';
import { useTheme } from '@/context/ThemeContext';
import { useFurigana } from '@/context/FuriganaContext';
import { appToast as toast } from '@/components/common/AppMessage';
import ConfirmationModal from '@/components/common/ConfirmationModal';
import Image from 'next/image';
import changelogData from '@/data/changelog.json';

// --- INLINE SVG COMPONENTS (ANTI ERROR #130) ---
const IconChevronDown = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <path d="m6 9 6 6 6-6"/>
    </svg>
);

const IconDashboard = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>
    </svg>
);

const IconLogOut = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>
    </svg>
);

const IconMenu = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>
    </svg>
);

const IconX = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
    </svg>
);

const IconMoon = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>
    </svg>
);

const IconSun = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>
    </svg>
);

const IconUser = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
    </svg>
);

const baseNavItems = [
    { href: '/kanji', label: 'Kanji' },
    { href: '/bunpo', label: 'Bunpo' },
    { href: '/kotoba', label: 'Kotoba' },
    { href: '/kana', label: 'Kana' },
    { href: '/tts', label: 'TTS' },
];

const avatarKana = ['あ', 'き', 'す', 'ね', 'ふ', 'ま', 'ゆ', 'り', 'を', 'ん'];
const avatarStyles = [
    'bg-rose-100 text-rose-700',
    'bg-amber-100 text-amber-800',
    'bg-emerald-100 text-emerald-800',
    'bg-cyan-100 text-cyan-800',
    'bg-pink-100 text-pink-800',
    'bg-lime-100 text-lime-800',
    'bg-orange-100 text-orange-800',
    'bg-teal-100 text-teal-800',
    'bg-yellow-100 text-yellow-800',
    'bg-sky-100 text-sky-800',
];

function ProfileAvatar({ user, size = 'desktop' }) {
    const seed = String(user.id || user.username || 'jbook');
    const hash = Array.from(seed).reduce((value, character) => (value * 31 + character.charCodeAt(0)) >>> 0, 7);
    const avatarIndex = hash % avatarKana.length;
    const dimensions = size === 'mobile' ? 'h-9 w-9 text-lg' : 'h-10 w-10 text-xl';

    return (
        <span className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full ring-2 ring-white/70 dark:ring-white/10 ${dimensions} ${!user.profile_image ? avatarStyles[avatarIndex] : 'bg-gray-100'}`}>
            {user.profile_image ? (
                <Image src={user.profile_image} alt="" fill sizes={size === 'mobile' ? '36px' : '40px'} unoptimized className="object-cover" />
            ) : (
                <span aria-hidden="true" className="font-japanese font-black leading-none">{avatarKana[avatarIndex]}</span>
            )}
        </span>
    );
}

export default function Navbar() {
    const { user, logout, loading } = useAuth();
    const { isPracticing } = usePractice();
    const { theme, toggleTheme, mounted } = useTheme();
    const { showFurigana, toggleFurigana } = useFurigana();
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [hasNewChangelog, setHasNewChangelog] = useState(false);
    const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
    const [scrolled, setScrolled] = useState(false);
    const [pendingNav, setPendingNav] = useState(null);
    const profileMenuRef = useRef(null);
    const pathname = usePathname();
    const navItems = !loading && !user
        ? [...baseNavItems, { href: '/practice', label: 'Latihan' }]
        : baseNavItems;

    // Detect scroll for opacity effect
    useEffect(() => {
        const handleScroll = () => setScrolled(window.scrollY > 10);
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    // Check if there is an unread changelog
    useEffect(() => {
        if (!changelogData || changelogData.length === 0) return;
        const latestVersion = changelogData[0]?.version;
        if (pathname === '/changelog') {
            setHasNewChangelog(false);
            return;
        }
        try {
            const lastSeen = localStorage.getItem('jbook_last_seen_changelog_version');
            if (lastSeen !== latestVersion) {
                setHasNewChangelog(true);
            } else {
                setHasNewChangelog(false);
            }
        } catch (e) {
            // Ignore
        }
    }, [pathname]);

    useEffect(() => {
        if (!isProfileMenuOpen) return undefined;

        const closeOnOutsideClick = (event) => {
            if (!profileMenuRef.current?.contains(event.target)) {
                setIsProfileMenuOpen(false);
            }
        };
        const closeOnEscape = (event) => {
            if (event.key === 'Escape') setIsProfileMenuOpen(false);
        };

        document.addEventListener('pointerdown', closeOnOutsideClick);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('pointerdown', closeOnOutsideClick);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [isProfileMenuOpen]);

    const isActive = (path) => {
        if (path === '/') return pathname === '/';
        return pathname.startsWith(path);
    };

    const getLinkClass = (path, mobile = false) => {
        const baseClass = mobile
            ? 'block rounded-lg px-3 py-2.5 text-[15px] font-semibold transition-colors duration-200'
            : 'rounded-lg px-2.5 py-2 text-sm font-semibold transition-colors duration-200';

        if (!mounted) return `${baseClass} text-gray-400`;

        const activeClass = 'text-accent-blue bg-accent-blue/10';
        
        const inactiveClass = theme === 'dark'
            ? "text-gray-400 hover:text-accent-blue hover:bg-white/5"
            : "text-gray-600 hover:text-accent-blue hover:bg-gray-100/50";

        return `${baseClass} ${isActive(path) ? activeClass : inactiveClass}`;
    };

    const handleNavClick = (e, href) => {
        if (isPracticing) {
            e.preventDefault();
            setPendingNav(href);
            return;
        }
        setIsMenuOpen(false);
    };

    const handleLogout = () => {
        setIsProfileMenuOpen(false);
        if (isPracticing) {
            setPendingNav('logout');
            return;
        }
        logout();
        setIsMenuOpen(false);
        toast.info('Kamu telah keluar akun.', { theme: theme === 'dark' ? 'dark' : 'colored' });
    };

    return (
        <>
            <nav
                className={`
                    fixed top-0 left-0 right-0 z-50
                    transition-all duration-300 ease-in-out
                    ${scrolled ? 'shadow-xl' : ''}
                    ${!mounted ? 'bg-white border-b border-gray-100' : 
                      theme === 'dark' 
                        ? 'bg-[#0b0b0d]/90 backdrop-blur-md border-b border-[#212127] shadow-lg shadow-black/20' 
                        : 'bg-[#faf9f6]/90 backdrop-blur-md border-b border-[#e5e5db] shadow-sm'
                    }
                `}
            >
                <div className="container mx-auto px-4">
                    <div className="flex h-16 items-center justify-between gap-3">
                        <div className="flex items-center">
                            <Link
                                href="/"
                                className={`flex shrink-0 items-center gap-2.5 text-xl font-japanese font-black transition-colors duration-200 sm:text-2xl ${
                                    !mounted ? 'text-accent-blue' : 
                                    theme === 'dark' ? 'text-accent-blue drop-shadow-[0_0_8px_rgba(56,189,248,0.25)]' : 'text-accent-blue'
                                }`}
                                onClick={(e) => handleNavClick(e, '/')}
                            >
                                <Image
                                    src="/icon-192.png"
                                    alt="Logo JBook" 
                                    width={40}
                                    height={40}
                                    priority
                                    className="h-10 w-10 shrink-0 rounded-xl object-cover transition-transform duration-300 group-hover:rotate-[-4deg] group-hover:scale-105 motion-reduce:transition-none motion-reduce:transform-none"
                                />
                                JBOOK
                            </Link>

                        </div>

                        {/* Desktop Nav Links */}
                        <div className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 font-japanese xl:flex">
                            {navItems.map(({ href, label }) => (
                                <Link
                                    key={href}
                                    href={href}
                                    className={`${getLinkClass(href)} group relative transition-transform hover:-translate-y-0.5 motion-reduce:transform-none`}
                                    onClick={(e) => handleNavClick(e, href)}
                                >
                                    {label}
                                    <span
                                        aria-hidden="true"
                                        className={`absolute bottom-1 left-1/2 h-0.5 w-[calc(100%-1.25rem)] -translate-x-1/2 origin-center rounded-full bg-accent-blue transition-transform duration-300 ease-out motion-reduce:transition-none ${isActive(href) ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100 group-focus-visible:scale-x-100'}`}
                                    />
                                </Link>
                            ))}

                        </div>

                        {/* Desktop Auth */}
                        <div className="hidden shrink-0 items-center gap-1.5 xl:flex">
                            <button
                                type="button"
                                onClick={toggleFurigana}
                                className={`inline-flex h-10 px-2.5 items-center justify-center gap-1 rounded-xl text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/60 ${
                                    !showFurigana 
                                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30' 
                                        : 'text-accent-blue hover:bg-black/5 dark:hover:bg-white/10'
                                }`}
                                aria-label={`Furigana: ${showFurigana ? 'Tampil' : 'Tersembunyi'}`}
                                title={`Furigana: ${showFurigana ? 'Tampil (Klik untuk sembunyikan)' : 'Tersembunyi (Klik untuk tampilkan)'}`}
                            >
                                <span className="font-japanese text-sm leading-none font-black" aria-hidden="true">振</span>
                                <span className="text-[11px] font-semibold">{showFurigana ? 'Furi ON' : 'Furi OFF'}</span>
                            </button>

                            <button
                                type="button"
                                onClick={toggleTheme}
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/60 ${theme === 'dark' ? 'text-amber-200 hover:bg-white/10' : 'text-accent-blue hover:bg-black/5'}`}
                                aria-label={`Aktifkan tema ${theme === 'dark' ? 'terang' : 'gelap'}`}
                                aria-pressed={theme === 'dark'}
                                title={`Tema ${theme === 'dark' ? 'terang' : 'gelap'}`}
                            >
                                {theme === 'dark' ? <IconSun className="h-[19px] w-[19px]" aria-hidden="true" /> : <IconMoon className="h-[18px] w-[18px]" aria-hidden="true" />}
                            </button>

                            {!loading && (
                                user ? (
                                    <div className="flex items-center gap-1">
                                        {user.is_staff && (
                                            <Link href="/admin" className={`rounded-lg px-2.5 py-2 text-sm font-semibold transition-colors hover:bg-accent-blue/10 ${theme === 'dark' ? 'text-accent-blue' : 'text-accent-blue'}`} onClick={(e) => handleNavClick(e, '/admin')}>
                                                Admin
                                            </Link>
                                        )}
                                        <div className="relative" ref={profileMenuRef}>
                                            <button
                                                type="button"
                                                onClick={() => setIsProfileMenuOpen((open) => !open)}
                                                className={`flex min-w-0 items-center gap-2 rounded-full py-1 pl-1 pr-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/60 ${theme === 'dark' ? 'hover:bg-white/10' : 'hover:bg-black/5'}`}
                                                aria-label={`Menu akun ${user.username}`}
                                                aria-haspopup="menu"
                                                aria-expanded={isProfileMenuOpen}
                                                aria-controls="profile-account-menu"
                                                title="Menu akun"
                                            >
                                                <ProfileAvatar user={user} />
                                                <span className={`max-w-28 truncate text-sm font-bold ${theme === 'dark' ? 'text-gray-200' : 'text-gray-700'}`}>{user.username}</span>
                                                <IconChevronDown className={`h-[15px] w-[15px] shrink-0 transition-transform ${isProfileMenuOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                                            </button>
                                            {isProfileMenuOpen && (
                                                <div
                                                    id="profile-account-menu"
                                                    role="menu"
                                                    aria-label="Menu akun"
                                                    className={`absolute right-0 top-full z-[60] mt-2 w-64 overflow-hidden rounded-xl border py-1 shadow-xl animate-in fade-in slide-in-from-top-2 zoom-in-95 duration-150 motion-reduce:animate-none ${theme === 'dark' ? 'border-white/10 bg-[#151519] text-gray-100 shadow-black/40' : 'border-gray-200 bg-white text-gray-900 shadow-black/10'}`}
                                                >
                                                    <div className={`border-b px-4 py-3 ${theme === 'dark' ? 'border-white/10' : 'border-gray-100'}`}>
                                                        <p className="truncate text-sm font-bold">{user.username}</p>
                                                        <p className={`truncate text-xs ${theme === 'dark' ? 'text-gray-400' : 'text-gray-500'}`}>{user.email}</p>
                                                    </div>
                                                    <Link
                                                        href="/dashboard"
                                                        role="menuitem"
                                                        onClick={(event) => {
                                                            handleNavClick(event, '/dashboard');
                                                            setIsProfileMenuOpen(false);
                                                        }}
                                                        className={`flex items-center gap-3 px-4 py-3 text-sm font-semibold transition-colors ${theme === 'dark' ? 'hover:bg-white/5' : 'hover:bg-gray-50'}`}
                                                    >
                                                        <IconDashboard className="h-[17px] w-[17px] text-accent-blue" aria-hidden="true" />
                                                        Dashboard
                                                    </Link>
                                                    <Link
                                                        href="/profile"
                                                        role="menuitem"
                                                        onClick={(event) => {
                                                            handleNavClick(event, '/profile');
                                                            setIsProfileMenuOpen(false);
                                                        }}
                                                        className={`flex items-center gap-3 px-4 py-3 text-sm font-semibold transition-colors ${theme === 'dark' ? 'hover:bg-white/5' : 'hover:bg-gray-50'}`}
                                                    >
                                                        <IconUser className="h-[17px] w-[17px] text-accent-blue" aria-hidden="true" />
                                                        Profil
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        role="menuitem"
                                                        onClick={handleLogout}
                                                        className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-semibold transition-colors ${theme === 'dark' ? 'text-red-300 hover:bg-red-400/10' : 'text-red-700 hover:bg-red-50'}`}
                                                    >
                                                        <IconLogOut className="h-[17px] w-[17px]" aria-hidden="true" />
                                                        Sign out
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2">
                                        <Link href="/login" onClick={(e) => handleNavClick(e, '/login')} className={getLinkClass('/login')}>
                                            Masuk
                                        </Link>
                                        <Link href="/register" onClick={(e) => handleNavClick(e, '/register')} className="rounded-lg bg-accent-blue px-3.5 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:bg-accent-blue/90">
                                            Daftar
                                        </Link>
                                    </div>
                                )
                            )}
                        </div>

                        {/* Mobile navigation toggle */}
                        <div className="flex items-center gap-1 xl:hidden">
                            <button
                                type="button"
                                onClick={toggleFurigana}
                                className={`inline-flex h-10 px-2 items-center justify-center gap-1 rounded-xl text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/60 ${
                                    !showFurigana 
                                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30' 
                                        : 'text-accent-blue hover:bg-black/5 dark:hover:bg-white/10'
                                }`}
                                aria-label={`Furigana: ${showFurigana ? 'Tampil' : 'Tersembunyi'}`}
                                title={`Furigana: ${showFurigana ? 'Tampil (Klik untuk sembunyikan)' : 'Tersembunyi (Klik untuk tampilkan)'}`}
                            >
                                <span className="font-japanese text-sm leading-none font-black" aria-hidden="true">振</span>
                                <span className="text-[10px] font-semibold">{showFurigana ? 'ON' : 'OFF'}</span>
                            </button>

                            <button
                                type="button"
                                onClick={toggleTheme}
                                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/60 ${theme === 'dark' ? 'text-amber-200 hover:bg-white/10' : 'text-accent-blue hover:bg-black/5'}`}
                                aria-label={`Aktifkan tema ${theme === 'dark' ? 'terang' : 'gelap'}`}
                                aria-pressed={theme === 'dark'}
                                title={`Tema ${theme === 'dark' ? 'terang' : 'gelap'}`}
                            >
                                {theme === 'dark' ? <IconSun className="h-[19px] w-[19px]" aria-hidden="true" /> : <IconMoon className="h-[18px] w-[18px]" aria-hidden="true" />}
                            </button>
                            <button
                                onClick={() => setIsMenuOpen((open) => !open)}
                                className={`group relative inline-flex h-10 w-10 items-center justify-center rounded-xl transition-[background-color,color,box-shadow] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/60 ${theme === 'dark' ? 'text-gray-300 hover:bg-white/10' : 'text-gray-700 hover:bg-black/5'} ${isMenuOpen ? 'bg-accent-blue/10 text-accent-blue' : ''}`}
                                aria-label={isMenuOpen ? 'Tutup menu' : 'Buka menu'}
                                aria-expanded={isMenuOpen}
                                aria-controls="mobile-navigation"
                                title={isMenuOpen ? 'Tutup menu' : 'Buka menu'}
                            >
                                    <IconMenu
                                    className={`h-[21px] w-[21px] absolute transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${isMenuOpen ? 'rotate-[-90deg] scale-50 opacity-0' : 'rotate-0 scale-100 opacity-100'}`}
                                    aria-hidden="true"
                                />
                                <IconX
                                    className={`h-[21px] w-[21px] absolute transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${isMenuOpen ? 'rotate-0 scale-100 opacity-100' : 'rotate-90 scale-50 opacity-0'}`}
                                    aria-hidden="true"
                                />
                            </button>
                        </div>
                    </div>
                </div>

                <div
                    id="mobile-navigation"
                    inert={!isMenuOpen}
                    aria-hidden={!isMenuOpen}
                    className={`
                        xl:hidden overflow-y-auto overscroll-contain origin-top transition-[max-height,opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none
                        ${isMenuOpen ? 'visible max-h-[calc(100dvh-4rem)] translate-y-0 opacity-100' : 'invisible max-h-0 -translate-y-2 opacity-0'}
                        ${!mounted ? 'bg-white border-gray-100' : (theme === 'dark' ? 'bg-[#0b0b0d] border-[#212127]' : 'bg-[#faf9f6] border-[#e5e5db]')} ${isMenuOpen ? 'border-t' : ''}
                    `}
                >
                    <div className="space-y-1 px-3 pb-3 pt-2 sm:px-5">
                        {navItems.map(({ href, label }, i) => (
                            <Link
                                key={href}
                                href={href}
                                className={`${getLinkClass(href, true)} transition-[opacity,transform,background-color,color] duration-200 motion-reduce:transition-none`}
                                onClick={(e) => handleNavClick(e, href)}
                                style={{
                                    transitionDelay: isMenuOpen ? `${Math.min(i, 5) * 25}ms` : '0ms',
                                    opacity: isMenuOpen ? 1 : 0,
                                    transform: isMenuOpen ? 'translateY(0)' : 'translateY(-4px)',
                                }}
                            >
                                {label}
                            </Link>
                        ))}

                    </div>

                    {!loading && user && (
                        <div className={`pt-3 pb-4 border-t ${!mounted ? 'border-gray-100' : (theme === 'dark' ? 'border-[#212127]' : 'border-gray-100')}`}>
                            <div className="space-y-1 px-4 pb-4 sm:px-6">
                                    <div className="flex min-w-0 items-center gap-3 py-2">
                                        <Link href="/profile" aria-label="Buka profil" onClick={(event) => handleNavClick(event, '/profile')}>
                                            <ProfileAvatar user={user} size="mobile" />
                                        </Link>
                                        <div className="min-w-0">
                                            <div className={`truncate text-sm font-semibold ${theme === 'dark' ? 'text-gray-100' : 'text-gray-900'}`}>{user.username}</div>
                                            <div className={`truncate text-xs ${theme === 'dark' ? 'text-gray-400' : 'text-gray-600'}`}>{user.email}</div>
                                        </div>
                                    </div>
                                    <Link href="/profile" className={getLinkClass('/profile', true)} onClick={(e) => handleNavClick(e, '/profile')}>
                                        Profil
                                    </Link>
                                    {user.is_staff && (
                                        <Link href="/admin" className={getLinkClass('/admin', true)} onClick={(e) => handleNavClick(e, '/admin')}>
                                            Admin Dashboard
                                        </Link>
                                    )}
                                    <Link href="/dashboard" className={getLinkClass('/dashboard', true)} onClick={(e) => handleNavClick(e, '/dashboard')}>
                                        Dashboard
                                    </Link>
                                    <button
                                        onClick={handleLogout}
                                        className={`block w-full rounded-lg px-3 py-2.5 text-left text-[15px] font-semibold transition-colors ${theme === 'dark' ? 'text-gray-400 hover:bg-white/5 hover:text-gray-100' : 'text-gray-600 hover:bg-black/5 hover:text-gray-900'}`}
                                    >
                                        Keluar
                                    </button>
                            </div>
                        </div>
                    )}
                    {!loading && !user && (
                        <div className={`grid grid-cols-2 gap-2 border-t px-4 py-4 sm:px-6 ${theme === 'dark' ? 'border-[#212127]' : 'border-gray-200'}`}>
                            <Link href="/login" onClick={(e) => handleNavClick(e, '/login')} className={`rounded-lg border px-4 py-2.5 text-center text-sm font-bold transition-colors ${theme === 'dark' ? 'border-white/10 text-gray-200 hover:bg-white/5' : 'border-gray-200 text-gray-800 hover:bg-black/5'}`}>
                                Masuk
                            </Link>
                            <Link href="/register" onClick={(e) => handleNavClick(e, '/register')} className="rounded-lg bg-accent-blue px-4 py-2.5 text-center text-sm font-bold text-white transition-colors hover:bg-accent-blue/90">
                                Daftar
                            </Link>
                        </div>
                    )}
                </div>
            </nav>

            {/* Spacer so content doesn't go under fixed navbar */}
            <div className="h-16" />

            <ConfirmationModal 
                isOpen={!!pendingNav}
                onClose={() => setPendingNav(null)}
                onConfirm={() => {
                    if (pendingNav === 'logout') {
                        logout();
                        toast.info('Kamu telah keluar akun.', { theme: theme === 'dark' ? 'dark' : 'colored' });
                        setIsMenuOpen(false);
                    } else {
                        window.location.href = pendingNav;
                    }
                    setPendingNav(null);
                }}
                title="Keluar Latihan?"
                message="Anda sedang dalam sesi latihan. Yakin ingin keluar? Progress latihan ini mungkin tidak tersimpan."
                confirmText="Ya, Keluar"
                cancelText="Batal"
            />
        </>
    );
}
