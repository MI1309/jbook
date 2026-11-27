'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Cookies from 'js-cookie';
import { API_URL } from '@/lib/api';
import { appToast as toast } from '@/components/common/AppMessage';
import StatCard from '@/components/admin/StatCard';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { AdminEmptyState, AdminErrorState, AdminSkeleton } from '@/components/admin/AdminFeedback';
import {
    AudioLines,
    BookOpen,
    Mic2,
    Search,
    Users,
    ArrowUpRight,
    Database,
    Plus,
    Download,
    Bell,
    Languages,
    Puzzle,
} from 'lucide-react';

const metrics = [
    { key: 'user_count', label: 'Total Users', icon: Users, href: '/admin/users', color: 'var(--accent-blue)' },
    { key: 'kanji_count', label: 'Total Kanji', icon: Languages, href: '/admin/kanji', color: 'var(--accent-gold)' },
    { key: 'vocab_count', label: 'Total Kosakata', icon: AudioLines, href: '/admin/kotoba', color: 'var(--accent-green)' },
    { key: 'bunpo_count', label: 'Total Bunpo', icon: BookOpen, href: '/admin/bunpo', color: 'var(--brand-red)' },
];

const quickActions = [
    { label: 'Tambah Kanji', href: '/admin/kanji/new', icon: Plus, primary: true },
    { label: 'Tambah Bunpo', href: '/admin/bunpo/new', icon: Plus, primary: false },
    { label: 'Tambah Kotoba', href: '/admin/kotoba/new', icon: Plus, primary: false },
    { label: 'Tambah Partikel', href: '/admin/particle/new', icon: Plus, primary: false },
    { label: 'Export Data', href: '/admin/export', icon: Download, primary: false },
];

const shortcuts = [
    { label: 'Kanji', desc: 'Karakter, kun/on-yomi & stroke', href: '/admin/kanji', icon: Languages },
    { label: 'Bunpo', desc: 'Tata bahasa & contoh', href: '/admin/bunpo', icon: BookOpen },
    { label: 'Kotoba', desc: 'Kosakata & bacaan', href: '/admin/kotoba', icon: AudioLines },
    { label: 'Bank Soal Partikel', desc: 'Partikel & kalimat soal', href: '/admin/particle', icon: Puzzle },
    { label: 'Pengumuman', desc: 'Banner & popup info', href: '/admin/announcements', icon: Bell },
    { label: 'Modul Kustom', desc: 'Dokkai & Choukai', href: '/admin/custom-modules', icon: Database },
    { label: 'Moderasi TTS', desc: 'Audit audio & sesi', href: '/admin/tts', icon: Mic2 },
    { label: 'Export', desc: 'Unduh dataset CSV', href: '/admin/export', icon: Download },
];

const collections = [
    { label: 'Kanji', key: 'kanji_count', href: '/admin/kanji', icon: Languages },
    { label: 'Bunpo', key: 'bunpo_count', href: '/admin/bunpo', icon: BookOpen },
    { label: 'Kotoba', key: 'vocab_count', href: '/admin/kotoba', icon: AudioLines },
];

function AdminDashboardContent() {
    const searchParams = useSearchParams();
    const initialQuery = searchParams.get('q') || '';
    const [stats, setStats] = useState(null);
    const [statsError, setStatsError] = useState('');
    const [query, setQuery] = useState(initialQuery);
    const [results, setResults] = useState([]);
    const [searching, setSearching] = useState(false);

    useEffect(() => {
        setQuery(initialQuery);
    }, [initialQuery]);

    const fetchStats = useCallback(async () => {
        setStatsError('');
        try {
            const token = Cookies.get('access_token');
            const response = await fetch(`${API_URL}/admin/stats`, { headers: { Authorization: `Bearer ${token}` } });
            if (!response.ok) throw new Error('Tidak dapat memuat statistik admin. Periksa koneksi atau akses akun, lalu coba lagi.');
            setStats(await response.json());
        } catch {
            setStatsError('Tidak dapat memuat statistik admin. Periksa koneksi atau akses akun, lalu coba lagi.');
        }
    }, []);

    useEffect(() => {
        fetchStats();
    }, [fetchStats]);

    useEffect(() => {
        if (!query.trim()) {
            setResults([]);
            return undefined;
        }
        let cancelled = false;
        const timer = setTimeout(async () => {
            setSearching(true);
            try {
                const token = Cookies.get('access_token');
                const response = await fetch(`${API_URL}/admin/search?q=${encodeURIComponent(query.trim())}`, { headers: { Authorization: `Bearer ${token}` } });
                if (!response.ok) throw new Error('Pencarian gagal');
                const data = await response.json();
                if (!cancelled) setResults(Array.isArray(data) ? data : []);
            } catch {
                if (!cancelled) toast.error('Pencarian admin gagal.');
            } finally {
                if (!cancelled) setSearching(false);
            }
        }, 350);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [query]);

    const hasContent = stats && (stats.kanji_count > 0 || stats.bunpo_count > 0 || stats.vocab_count > 0);

    return (
        <div className="mx-auto max-w-[1440px] space-y-7 pb-10">
            <AdminPageHeader
                title="Overview"
                description="Ringkasan aktivitas dan konten JBook."
                breadcrumbs={[{ label: 'Overview' }]}
                action={
                    <div className="flex flex-wrap gap-2">
                        {quickActions.map(({ label, href, icon: Icon, primary }) => (
                            <Link
                                key={href}
                                href={href}
                                className={
                                    primary
                                        ? 'inline-flex items-center gap-2 rounded-xl bg-[var(--brand-red)] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-red)]'
                                        : 'inline-flex items-center gap-2 rounded-xl border border-[var(--admin-divider)] bg-[var(--admin-surface)] px-3.5 py-2.5 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--admin-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-blue)]'
                                }
                            >
                                <Icon size={16} aria-hidden="true" /> {label}
                            </Link>
                        ))}
                    </div>
                }
            />

            <section aria-label="Statistik" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {statsError ? (
                    <div className="sm:col-span-2 xl:col-span-4"><AdminErrorState title="Statistik belum tersedia" message={statsError} onRetry={fetchStats} /></div>
                ) : metrics.map(metric => <StatCard key={metric.key} {...metric} value={stats?.[metric.key]} loading={!stats} />)}
            </section>

            <section aria-label="Navigasi cepat" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {shortcuts.map(({ label, desc, href, icon: Icon }) => (
                    <Link
                        key={href}
                        href={href}
                        className="admin-surface group flex items-center justify-between gap-4 rounded-2xl border p-4 transition-colors hover:bg-[var(--admin-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-red)]"
                    >
                        <div className="flex min-w-0 items-center gap-3.5">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--admin-control)] text-[var(--admin-muted)] transition-colors group-hover:text-[var(--foreground)]">
                                <Icon size={18} aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[var(--foreground)]">{label}</p>
                                <p className="truncate text-xs text-[var(--admin-muted)]">{desc}</p>
                            </div>
                        </div>
                        <ArrowUpRight size={16} className="shrink-0 text-[var(--admin-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                    </Link>
                ))}
            </section>

            <section className="admin-surface rounded-2xl border">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--admin-divider)] p-5 sm:px-6">
                    <div>
                        <h2 className="text-base font-semibold text-[var(--foreground)]">Ringkasan konten</h2>
                        <p className="mt-1 text-sm text-[var(--admin-muted)]">Jumlah data di setiap koleksi utama.</p>
                    </div>
                    <label className="flex h-10 w-full max-w-xs items-center gap-2 rounded-xl border border-[var(--admin-divider)] bg-[var(--admin-control)] px-3 text-[var(--admin-muted)] focus-within:border-[var(--accent-blue)]">
                        <Search size={16} aria-hidden="true" />
                        <input
                            value={query}
                            onChange={event => setQuery(event.target.value)}
                            placeholder="Cari kanji atau materi..."
                            aria-label="Cari kanji atau materi"
                            className="min-w-0 flex-1 bg-transparent text-sm text-[var(--foreground)] placeholder:text-[var(--admin-muted)] focus-visible:outline-none"
                        />
                        {searching && <span className="size-4 animate-spin rounded-full border-2 border-[var(--admin-divider)] border-t-[var(--brand-red)]" />}
                    </label>
                </div>

                {query.trim() ? (
                    <div className="divide-y divide-[var(--admin-divider)]">
                        {results.length ? results.map((item, index) => {
                            const type = item.type === 'grammar' ? 'bunpo' : item.type === 'vocab' ? 'kotoba' : item.type;
                            return (
                                <Link
                                    key={`${item.type}-${item.id}-${index}`}
                                    href={`/admin/${type}/${item.id}`}
                                    className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-[var(--admin-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-red)] sm:px-6"
                                >
                                    <span className="min-w-0">
                                        <span className="block truncate text-sm font-medium text-[var(--foreground)]">{item.title}</span>
                                        <span className="mt-1 block text-xs capitalize text-[var(--admin-muted)]">{type}</span>
                                    </span>
                                    <ArrowUpRight size={17} className="shrink-0 text-[var(--admin-muted)]" aria-hidden="true" />
                                </Link>
                            );
                        }) : (
                            <div className="px-6 py-10 text-center">
                                <Search size={24} className="mx-auto text-[var(--admin-muted)]" aria-hidden="true" />
                                <p className="mt-3 text-sm font-medium text-[var(--foreground)]">Belum ada hasil</p>
                                <p className="mt-1 text-sm text-[var(--admin-muted)]">Coba kata kunci yang berbeda.</p>
                            </div>
                        )}
                    </div>
                ) : !stats ? (
                    <AdminSkeleton rows={3} />
                ) : hasContent ? (
                    <div className="divide-y divide-[var(--admin-divider)]">
                        {collections.map(({ label, key, href, icon: Icon }) => (
                            <Link
                                key={key}
                                href={href}
                                className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-[var(--admin-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-red)] sm:px-6"
                            >
                                <span className="flex items-center gap-3">
                                    <span className="flex size-9 items-center justify-center rounded-xl bg-[var(--admin-control)] text-[var(--admin-muted)]">
                                        <Icon size={17} aria-hidden="true" />
                                    </span>
                                    <span className="text-sm font-medium text-[var(--foreground)]">{label}</span>
                                </span>
                                <span className="flex items-center gap-2 text-sm tabular-nums text-[var(--admin-muted)]">
                                    {Number(stats[key] || 0).toLocaleString('id-ID')}
                                    <ArrowUpRight size={15} aria-hidden="true" />
                                </span>
                            </Link>
                        ))}
                    </div>
                ) : (
                    <AdminEmptyState title="Belum ada data" message="Mulai isi koleksi pembelajaran JBook." href="/admin/bunpo" actionLabel="Buka Bunpo" icon={Database} />
                )}
            </section>
        </div>
    );
}

export default function AdminDashboard() {
    return (
        <Suspense fallback={<AdminSkeleton rows={6} />}>
            <AdminDashboardContent />
        </Suspense>
    );
}