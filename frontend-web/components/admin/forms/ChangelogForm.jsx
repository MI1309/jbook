'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Cookies from 'js-cookie';
import { API_URL } from '@/lib/api';
import { appToast as toast } from '@/components/common/AppMessage';
import AdminFormShell from '@/components/admin/AdminFormShell';
import { AdminSkeleton } from '@/components/admin/AdminFeedback';
import MarkdownContent from '@/components/common/MarkdownContent';
import { Eye, Pencil } from 'lucide-react';

const today = () => {
    const localDate = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 10);
};

const createEmptyRelease = () => ({
    version: '',
    title: '',
    summary: '',
    markdown: '',
    category: 'feature',
    badge: '',
    release_date: today(),
    is_published: false,
});

const fieldClass = 'w-full rounded-lg border border-[var(--admin-divider)] bg-[var(--admin-control)] px-3 py-2.5 text-sm text-[var(--foreground)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-blue)]';

export default function ChangelogForm({ isEdit = false }) {
    const { id } = useParams();
    const router = useRouter();
    const [data, setData] = useState(createEmptyRelease);
    const [loading, setLoading] = useState(isEdit);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [preview, setPreview] = useState(true);

    useEffect(() => {
        if (!isEdit) return undefined;
        let cancelled = false;
        const load = async () => {
            try {
                const response = await fetch(`${API_URL}/admin/changelog/${id}`, {
                    headers: { Authorization: `Bearer ${Cookies.get('access_token')}` },
                    cache: 'no-store',
                });
                if (!response.ok) throw new Error(response.status === 404 ? 'Rilis tidak ditemukan.' : `Gagal memuat rilis (${response.status}).`);
                const release = await response.json();
                if (!cancelled) setData({
                    version: release.version,
                    title: release.title,
                    summary: release.summary,
                    markdown: release.markdown,
                    category: release.category,
                    badge: release.badge || '',
                    release_date: release.release_date,
                    is_published: release.is_published,
                });
            } catch (loadError) {
                if (!cancelled) setError(loadError.message || 'Tidak dapat memuat rilis.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, [id, isEdit]);

    const update = (patch) => setData(current => ({ ...current, ...patch }));

    const submit = async (event) => {
        event.preventDefault();
        setError('');
        if (!data.version.trim() || !data.title.trim() || !data.summary.trim() || !data.markdown.trim() || !data.release_date) {
            setError('Versi, judul, ringkasan, tanggal, dan isi Markdown wajib diisi.');
            return;
        }
        setSaving(true);
        try {
            const response = await fetch(isEdit ? `${API_URL}/admin/changelog/${id}` : `${API_URL}/admin/changelog`, {
                method: isEdit ? 'PUT' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${Cookies.get('access_token')}`,
                },
                body: JSON.stringify(data),
            });
            if (!response.ok) {
                const payload = await response.json().catch(() => null);
                throw new Error(payload?.detail || `Gagal menyimpan changelog (${response.status}).`);
            }
            toast.success(data.is_published ? 'Rilis changelog berhasil diterbitkan.' : 'Draft changelog berhasil disimpan.');
            router.push('/admin/changelog');
        } catch (saveError) {
            setError(saveError.message || 'Gagal menyimpan changelog.');
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <AdminSkeleton rows={6} />;

    return (
        <AdminFormShell
            title={isEdit ? `Edit rilis ${data.version || ''}` : 'Buat rilis changelog'}
            breadcrumbs={[{ label: 'Changelog', href: '/admin/changelog' }, { label: isEdit ? 'Edit rilis' : 'Rilis baru' }]}
            backHref="/admin/changelog"
            onSubmit={submit}
            saving={saving}
            error={error}
            submitLabel={isEdit ? 'Simpan rilis' : 'Simpan rilis'}
        >
            <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5"><span className="text-sm font-medium">Versi *</span><input required maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9.+-]{0,39}" placeholder="v1.4.0" className={fieldClass} value={data.version} onChange={event => update({ version: event.target.value })} /></label>
                <label className="block space-y-1.5"><span className="text-sm font-medium">Tanggal rilis *</span><input required type="date" className={fieldClass} value={data.release_date} onChange={event => update({ release_date: event.target.value })} /></label>
            </div>
            <label className="block space-y-1.5"><span className="text-sm font-medium">Judul *</span><input required maxLength={255} className={fieldClass} value={data.title} onChange={event => update({ title: event.target.value })} /></label>
            <label className="block space-y-1.5"><span className="text-sm font-medium">Ringkasan *</span><textarea required maxLength={1000} rows={2} className={fieldClass} value={data.summary} onChange={event => update({ summary: event.target.value })} /></label>
            <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5"><span className="text-sm font-medium">Kategori *</span><select className={fieldClass} value={data.category} onChange={event => update({ category: event.target.value })}><option value="feature">Fitur Baru</option><option value="fix">Perbaikan Bug</option><option value="improvement">Peningkatan</option></select></label>
                <label className="block space-y-1.5"><span className="text-sm font-medium">Badge (opsional)</span><input maxLength={80} placeholder="Terbaru" className={fieldClass} value={data.badge} onChange={event => update({ badge: event.target.value })} /></label>
            </div>
            <section className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="changelog-markdown" className="text-sm font-semibold">Isi Markdown *</label>
                    <div className="inline-flex rounded-lg border border-[var(--admin-divider)] p-1" aria-label="Mode editor Markdown">
                        <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${!preview ? 'bg-[var(--admin-hover)]' : ''}`}><Pencil size={14} /> Tulis</button>
                        <button type="button" aria-pressed={preview} onClick={() => setPreview(true)} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${preview ? 'bg-[var(--admin-hover)]' : ''}`}><Eye size={14} /> Preview</button>
                    </div>
                </div>
                <p className="text-xs text-[var(--admin-muted)]">Mendukung heading, daftar, kutipan, tautan, teks tebal/miring, kode, dan blok kode. HTML mentah ditampilkan sebagai teks.</p>
                <div className={`grid gap-4 ${preview ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
                    <textarea id="changelog-markdown" required rows={18} maxLength={50000} spellCheck={false} placeholder={'## Fitur baru\n\n- Tulis pembaruan di sini\n- **Gunakan Markdown** untuk format'} className={`${fieldClass} resize-y font-mono text-xs leading-6`} value={data.markdown} onChange={event => update({ markdown: event.target.value })} />
                    {preview && <div className="min-h-64 rounded-xl border border-[var(--admin-divider)] bg-[var(--admin-surface)] p-4"><p className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--admin-muted)]">Preview</p><MarkdownContent source={data.markdown} /></div>}
                </div>
            </section>
            <label className="flex items-start gap-3 rounded-xl border border-[var(--admin-divider)] bg-[var(--admin-control)] p-4 text-sm"><input type="checkbox" checked={data.is_published} onChange={event => update({ is_published: event.target.checked })} className="mt-0.5" /><span><span className="block font-semibold">Terbitkan rilis</span><span className="mt-1 block text-xs text-[var(--admin-muted)]">Jika dinonaktifkan, rilis hanya tersimpan sebagai draft dan tidak tampil untuk pengunjung.</span></span></label>
        </AdminFormShell>
    );
}
