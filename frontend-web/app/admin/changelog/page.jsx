'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Cookies from 'js-cookie';
import { API_URL } from '@/lib/api';
import { appToast as toast } from '@/components/common/AppMessage';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import AdminDataTable from '@/components/admin/AdminDataTable';
import AdminConfirmDialog from '@/components/admin/AdminConfirmDialog';
import { AdminErrorState } from '@/components/admin/AdminFeedback';
import { Download, Plus } from 'lucide-react';

const categoryLabels = {
    feature: 'Fitur Baru',
    fix: 'Perbaikan Bug',
    improvement: 'Peningkatan',
};

export default function AdminChangelogPage() {
    const [releases, setReleases] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [pendingDelete, setPendingDelete] = useState(null);

    const fetchReleases = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const response = await fetch(`${API_URL}/admin/changelog`, {
                headers: { Authorization: `Bearer ${Cookies.get('access_token')}` },
                cache: 'no-store',
            });
            if (!response.ok) throw new Error(`Gagal memuat changelog (${response.status}).`);
            const data = await response.json();
            if (!Array.isArray(data)) throw new Error('Format daftar changelog tidak valid.');
            setReleases(data);
        } catch (fetchError) {
            setError(fetchError.message || 'Tidak dapat memuat changelog.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { fetchReleases(); }, [fetchReleases]);

    const exportMarkdown = async (release) => {
        try {
            const response = await fetch(`${API_URL}/admin/changelog/${release.id}/export`, {
                headers: { Authorization: `Bearer ${Cookies.get('access_token')}` },
            });
            if (!response.ok) throw new Error(`Gagal mengekspor Markdown (${response.status}).`);
            const blob = await response.blob();
            const objectUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = objectUrl;
            link.download = `changelog-${release.version}.md`;
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        } catch (exportError) {
            toast.error(exportError.message || 'Tidak dapat mengekspor changelog.');
        }
    };

    const deleteRelease = async () => {
        if (!pendingDelete) return;
        try {
            const response = await fetch(`${API_URL}/admin/changelog/${pendingDelete.id}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${Cookies.get('access_token')}` },
            });
            if (!response.ok) throw new Error(`Gagal menghapus rilis (${response.status}).`);
            toast.success('Rilis changelog berhasil dihapus.');
            await fetchReleases();
        } catch (deleteError) {
            toast.error(deleteError.message || 'Gagal menghapus rilis.');
        } finally {
            setPendingDelete(null);
        }
    };

    const columns = [
        { key: 'version', label: 'Versi', render: release => <span className="font-semibold">{release.version}</span> },
        { key: 'title', label: 'Judul' },
        { key: 'category', label: 'Kategori', render: release => categoryLabels[release.category] || release.category },
        { key: 'release_date', label: 'Tanggal' },
        { key: 'is_published', label: 'Status', render: release => release.is_published ? 'Terbit' : 'Draft' },
        {
            key: 'preview',
            label: 'Preview Markdown',
            render: release => <div className="max-w-xs truncate text-xs text-[var(--admin-muted)]">{release.summary}</div>,
        },
        {
            key: 'export',
            label: 'Ekspor',
            render: release => <button type="button" onClick={() => exportMarkdown(release)} aria-label={`Ekspor ${release.version} sebagai Markdown`} className="rounded-lg p-2 hover:bg-[var(--admin-hover)]"><Download size={16} /></button>,
        },
    ];

    return (
        <div className="space-y-5">
            <AdminPageHeader
                title="Changelog"
                description="Tulis, preview, dan terbitkan catatan rilis dalam Markdown."
                breadcrumbs={[{ label: 'Changelog' }]}
                action={<Link href="/admin/changelog/new" className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand-red)] px-4 py-2.5 text-sm font-medium text-white"><Plus size={16} /> Rilis baru</Link>}
            />
            {error
                ? <AdminErrorState title="Changelog gagal dimuat" message={error} onRetry={fetchReleases} />
                : <AdminDataTable
                    columns={columns}
                    rows={releases}
                    getRowId={release => release.id}
                    loading={loading}
                    emptyTitle="Belum ada rilis"
                    emptyMessage="Buat rilis pertama dan simpan sebagai draft atau langsung terbitkan."
                    page={1}
                    pages={1}
                    onPageChange={() => {}}
                    onEdit={release => `/admin/changelog/${release.id}/edit`}
                    onDelete={release => setPendingDelete({ ...release, label: release.version })}
                />}
            {releases.length > 0 && (
                <p className="text-xs text-[var(--admin-muted)]">Rilis dengan status draft hanya terlihat di admin. Konten Markdown ditampilkan di situs setelah diterbitkan.</p>
            )}
            <AdminConfirmDialog open={!!pendingDelete} onCancel={() => setPendingDelete(null)} onConfirm={deleteRelease} itemLabel={pendingDelete?.version ? `rilis ${pendingDelete.version}` : 'rilis'} />
        </div>
    );
}
