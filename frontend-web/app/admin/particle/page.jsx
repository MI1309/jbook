'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Cookies from 'js-cookie';
import { useDebounce } from 'use-debounce';
import { Download, Plus, RefreshCw, Search } from 'lucide-react';
import { API_URL } from '@/lib/api';
import { appToast as toast } from '@/components/common/AppMessage';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminFilterBar from '@/components/admin/AdminFilterBar';
import AdminDataTable from '@/components/admin/AdminDataTable';
import AdminConfirmDialog from '@/components/admin/AdminConfirmDialog';
import { AdminErrorState } from '@/components/admin/AdminFeedback';

const LIMIT = 20;
const LEVELS = [5, 4, 3, 2, 1];

const LEVEL_STYLES = {
    5: 'border-[var(--admin-success-border)] bg-[var(--admin-success-bg)] text-[var(--admin-success)]',
    4: 'border-[var(--accent-blue)]/25 bg-[var(--accent-blue)]/10 text-[var(--accent-blue)]',
    3: 'border-[var(--accent-gold)]/30 bg-[var(--accent-gold)]/15 text-[var(--foreground)]',
    2: 'border-[var(--admin-danger-border)] bg-[var(--admin-danger-bg)] text-[var(--admin-danger)]',
    1: 'border-[var(--admin-divider)] bg-[var(--admin-control)] text-[var(--admin-muted)]',
};

const inputClass =
    'rounded-xl border border-[var(--admin-divider)] bg-[var(--admin-control)] px-4 py-2.5 text-sm text-[var(--foreground)] ' +
    'placeholder:text-[var(--admin-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-blue)]';

const secondaryButtonClass =
    'inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--admin-divider)] px-4 py-2.5 text-sm font-medium ' +
    'text-[var(--foreground)] transition-colors hover:bg-[var(--admin-hover)] disabled:cursor-not-allowed disabled:opacity-50 ' +
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-red)]';

export default function ParticleAdminPage() {
    const [particles, setParticles] = useState([]);
    const [pagination, setPagination] = useState({ total: 0, page: 1, pages: 1 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [debouncedSearch] = useDebounce(search, 350);
    const [filterLevel, setFilterLevel] = useState('');
    const [page, setPage] = useState(1);
    const [sortKey, setSortKey] = useState('jlpt_level');
    const [sortDir, setSortDir] = useState('asc');
    const [pendingDelete, setPendingDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const fetchParticles = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
            if (filterLevel) params.set('level', filterLevel);
            if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());

            const response = await fetch(`${API_URL}/admin/particle?${params.toString()}`, {
                headers: { Authorization: `Bearer ${Cookies.get('access_token')}` },
            });
            if (!response.ok) throw new Error(`Gagal memuat data partikel (${response.status}).`);
            const payload = await response.json();
            if (Array.isArray(payload)) {
                setParticles(payload);
                setPagination({ total: payload.length, page: 1, pages: 1 });
            } else {
                setParticles(payload.items || []);
                setPagination({
                    total: Number(payload.total) || 0,
                    page: Number(payload.page) || page,
                    pages: Math.max(1, Number(payload.pages) || 1),
                });
            }
        } catch (fetchError) {
            setError(fetchError.message || 'Tidak dapat memuat bank soal partikel.');
            setParticles([]);
        } finally {
            setLoading(false);
        }
    }, [debouncedSearch, filterLevel, page]);

    useEffect(() => {
        fetchParticles();
    }, [fetchParticles]);

    const sortedRows = useMemo(() => {
        const list = [...particles];
        list.sort((a, b) => {
            const valA = sortKey === 'sentences' ? (a.sentences?.length || 0) : (a[sortKey] ?? '');
            const valB = sortKey === 'sentences' ? (b.sentences?.length || 0) : (b[sortKey] ?? '');
            if (typeof valA === 'number' && typeof valB === 'number') {
                return sortDir === 'asc' ? valA - valB : valB - valA;
            }
            return sortDir === 'asc'
                ? String(valA).localeCompare(String(valB))
                : String(valB).localeCompare(String(valA));
        });
        return list;
    }, [particles, sortDir, sortKey]);

    const handleSort = (key, dir) => {
        setSortKey(key);
        setSortDir(dir);
    };

    const resetFilters = () => {
        setSearch('');
        setFilterLevel('');
        setPage(1);
    };

    const handleExportCsv = async () => {
        const params = new URLSearchParams();
        if (filterLevel) params.set('level', filterLevel);
        try {
            const response = await fetch(`${API_URL}/admin/particle/export/csv?${params.toString()}`, {
                headers: { Authorization: `Bearer ${Cookies.get('access_token')}` },
            });
            if (!response.ok) throw new Error('Gagal mengekspor CSV partikel.');
            const url = URL.createObjectURL(await response.blob());
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = `particle_${new Date().toISOString().slice(0, 10)}.csv`;
            anchor.click();
            URL.revokeObjectURL(url);
            toast.success('Data partikel berhasil diekspor.');
        } catch (exportError) {
            toast.error(exportError.message || 'Gagal mengekspor data.');
        }
    };

    const confirmDelete = async () => {
        if (!pendingDelete || deleting) return;
        setDeleting(true);
        try {
            const response = await fetch(`${API_URL}/admin/particle/${pendingDelete.id}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${Cookies.get('access_token')}` },
            });
            if (!response.ok) throw new Error('Gagal menghapus partikel.');
            toast.success(`Partikel "${pendingDelete.character}" berhasil dihapus.`);
            setPendingDelete(null);
            if (particles.length === 1 && page > 1) setPage(page - 1);
            else fetchParticles();
        } catch (deleteError) {
            toast.error(deleteError.message || 'Gagal menghapus partikel.');
        } finally {
            setDeleting(false);
        }
    };

    const columns = [
        {
            key: 'character',
            label: 'Partikel',
            sortable: true,
            render: (row) => <span className="font-japanese text-lg font-bold text-[var(--foreground)]">{row.character}</span>,
        },
        {
            key: 'meaning',
            label: 'Arti / Fungsi',
            sortable: true,
            render: (row) => <span className="line-clamp-2 text-[var(--foreground)]">{row.meaning}</span>,
        },
        {
            key: 'sentences',
            label: 'Bank Soal',
            sortable: true,
            render: (row) => (
                <span className="inline-flex rounded-lg border border-[var(--admin-divider)] bg-[var(--admin-control)] px-2.5 py-1 text-xs font-medium text-[var(--admin-muted)]">
                    {Array.isArray(row.sentences) ? row.sentences.length : 0} kalimat
                </span>
            ),
        },
        {
            key: 'jlpt_level',
            label: 'Level',
            sortable: true,
            render: (row) => (
                <span className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-semibold ${LEVEL_STYLES[row.jlpt_level] || ''}`}>
                    N{row.jlpt_level}
                </span>
            ),
        },
    ];

    const activeCount = (search ? 1 : 0) + (filterLevel ? 1 : 0);

    return (
        <div className="space-y-6">
            <AdminPageHeader
                title="Bank Soal Partikel"
                description="Kelola partikel bahasa Jepang dan bank soal kalimat rumpang."
                breadcrumbs={[{ label: 'Bank Soal Partikel' }]}
                action={
                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={handleExportCsv} className={secondaryButtonClass}>
                            <Download size={16} aria-hidden="true" /> Export CSV
                        </button>
                        <Link
                            href="/admin/particle/new"
                            className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand-red)] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-red)]"
                        >
                            <Plus size={16} aria-hidden="true" /> Tambah Partikel
                        </Link>
                    </div>
                }
            />

            <AdminFilterBar activeCount={activeCount} onReset={activeCount > 0 ? resetFilters : undefined}>
                <div className="relative min-w-0 flex-1">
                    <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--admin-muted)]" />
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => {
                            setSearch(event.target.value);
                            setPage(1);
                        }}
                        placeholder="Cari partikel, arti, atau penjelasan..."
                        aria-label="Cari partikel"
                        className={`${inputClass} w-full pl-10`}
                    />
                </div>
                <select
                    value={filterLevel}
                    onChange={(event) => {
                        setFilterLevel(event.target.value);
                        setPage(1);
                    }}
                    aria-label="Filter level JLPT"
                    className={`${inputClass} w-full sm:w-44`}
                >
                    <option value="">Semua level JLPT</option>
                    {LEVELS.map((level) => (
                        <option key={level} value={level}>N{level}</option>
                    ))}
                </select>
                <button
                    type="button"
                    onClick={fetchParticles}
                    disabled={loading}
                    className={secondaryButtonClass}
                    aria-label="Muat ulang data partikel"
                >
                    <RefreshCw size={16} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
                    <span className="hidden sm:inline">Muat ulang</span>
                </button>
            </AdminFilterBar>

            <div className="space-y-3">
                <p className="px-1 text-sm text-[var(--admin-muted)]" role="status" aria-live="polite">
                    {loading ? 'Memuat data...' : `${pagination.total} partikel ditemukan`}
                    {!loading && pagination.pages > 1 && ` · halaman ${pagination.page} dari ${pagination.pages}`}
                </p>

                {error ? (
                    <AdminErrorState title="Bank soal partikel gagal dimuat" message={error} onRetry={fetchParticles} />
                ) : (
                    <AdminDataTable
                        caption="Daftar partikel dan jumlah bank soal kalimat"
                        columns={columns}
                        rows={sortedRows}
                        getRowId={(row) => row.id}
                        loading={loading}
                        emptyTitle="Belum ada data partikel"
                        emptyMessage="Tambahkan partikel dan kalimat rumpang untuk bank soal latihan."
                        onEdit={(row) => `/admin/particle/${row.id}/edit`}
                        onDelete={(row) => setPendingDelete({ id: row.id, character: row.character })}
                        page={pagination.page}
                        pages={pagination.pages}
                        onPageChange={setPage}
                        sortKey={sortKey}
                        sortDir={sortDir}
                        onSort={handleSort}
                    />
                )}
            </div>

            <AdminConfirmDialog
                open={Boolean(pendingDelete)}
                onCancel={() => !deleting && setPendingDelete(null)}
                onConfirm={confirmDelete}
                itemLabel={pendingDelete ? `partikel "${pendingDelete.character}"` : 'partikel ini'}
                busy={deleting}
            />
        </div>
    );
}
