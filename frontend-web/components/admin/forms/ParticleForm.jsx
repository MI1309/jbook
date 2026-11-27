'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Cookies from 'js-cookie';
import { API_URL } from '@/lib/api';
import { appToast as toast } from '@/components/common/AppMessage';
import AdminFormShell from '@/components/admin/AdminFormShell';
import { AdminSkeleton } from '@/components/admin/AdminFeedback';
import DynamicObjectList from '@/components/admin/form/DynamicObjectList';

const initialData = {
    character: '',
    meaning: '',
    explanation: '',
    jlpt_level: 5,
    sentences: [],
};

const fieldClass =
    'w-full rounded-lg border border-[var(--admin-divider)] bg-[var(--admin-control)] px-3 py-2.5 text-sm text-[var(--foreground)] ' +
    'placeholder:text-[var(--admin-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-blue)]';

const sentenceFields = [
    { name: 'sentence', label: 'Kalimat Soal (gunakan ( ) untuk bagian rumpang)', type: 'text' },
    { name: 'reading', label: 'Cara Baca / Furigana (opsional)', type: 'text' },
    { name: 'meaning', label: 'Terjemahan Indonesia', type: 'textarea', rows: 2 },
];

export default function ParticleForm({ isNew = false }) {
    const { id } = useParams();
    const router = useRouter();
    const [data, setData] = useState(initialData);
    const [isDirty, setIsDirty] = useState(false);
    const [loading, setLoading] = useState(!isNew);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const updateData = (patch) => {
        setIsDirty(true);
        setData((current) => ({ ...current, ...patch }));
    };

    useEffect(() => {
        if (isNew) return undefined;
        let cancelled = false;
        const load = async () => {
            try {
                const response = await fetch(`${API_URL}/admin/particle/${id}`, {
                    headers: { Authorization: `Bearer ${Cookies.get('access_token')}` },
                });
                if (!response.ok) {
                    throw new Error(response.status === 404 ? 'Partikel tidak ditemukan.' : `Gagal memuat partikel (${response.status}).`);
                }
                const item = await response.json();
                if (!cancelled) {
                    setData({
                        ...initialData,
                        ...item,
                        sentences: Array.isArray(item.sentences) ? item.sentences : [],
                    });
                }
            } catch (loadError) {
                if (!cancelled) setError(loadError.message || 'Tidak dapat memuat partikel.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, [id, isNew]);

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError('');
        if (!data.character.trim() || !data.meaning.trim() || !data.explanation.trim()) {
            setError('Karakter partikel, arti, dan penjelasan wajib diisi.');
            return;
        }
        setSaving(true);
        try {
            const payload = {
                character: data.character.trim(),
                meaning: data.meaning.trim(),
                explanation: data.explanation.trim(),
                jlpt_level: Number(data.jlpt_level) || 5,
                sentences: (data.sentences || []).filter((s) => s.sentence?.trim() || s.meaning?.trim()),
            };
            const response = await fetch(
                isNew ? `${API_URL}/admin/particle` : `${API_URL}/admin/particle/${id}`,
                {
                    method: isNew ? 'POST' : 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${Cookies.get('access_token')}`,
                    },
                    body: JSON.stringify(payload),
                }
            );
            if (!response.ok) throw new Error(`Gagal menyimpan partikel (${response.status}).`);
            toast.success(isNew ? 'Partikel berhasil ditambahkan.' : 'Partikel berhasil diperbarui.');
            router.push('/admin/particle');
        } catch (saveError) {
            setError(saveError.message || 'Gagal menyimpan partikel.');
            toast.error(saveError.message || 'Gagal menyimpan partikel.');
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <AdminSkeleton rows={5} />;

    return (
        <AdminFormShell
            title={isNew ? 'Tambah Partikel' : `Edit Partikel: ${data.character || `#${id}`}`}
            description="Kelola data partikel beserta bank soal kalimat rumpang (placeholder)."
            breadcrumbs={[
                { label: 'Bank Soal Partikel', href: '/admin/particle' },
                { label: isNew ? 'Baru' : 'Edit' },
            ]}
            backHref="/admin/particle"
            onSubmit={handleSubmit}
            saving={saving}
            error={error}
            isDirty={isDirty}
            submitLabel={isNew ? 'Simpan Partikel' : 'Simpan perubahan'}
        >
            <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5">
                    <span className="text-sm font-medium text-[var(--foreground)]">Karakter Partikel *</span>
                    <input
                        required
                        maxLength={10}
                        placeholder="Contoh: は, が, を, まで"
                        className={`${fieldClass} font-japanese text-lg font-semibold`}
                        value={data.character}
                        onChange={(event) => updateData({ character: event.target.value })}
                    />
                </label>

                <label className="block space-y-1.5">
                    <span className="text-sm font-medium text-[var(--foreground)]">Level JLPT *</span>
                    <select
                        className={fieldClass}
                        value={data.jlpt_level}
                        onChange={(event) => updateData({ jlpt_level: Number(event.target.value) })}
                    >
                        {[5, 4, 3, 2, 1].map((level) => (
                            <option key={level} value={level}>N{level}</option>
                        ))}
                    </select>
                </label>
            </div>

            <label className="block space-y-1.5">
                <span className="text-sm font-medium text-[var(--foreground)]">Arti / Fungsi Singkat *</span>
                <input
                    required
                    maxLength={255}
                    placeholder="Contoh: Penanda topik kalimat"
                    className={fieldClass}
                    value={data.meaning}
                    onChange={(event) => updateData({ meaning: event.target.value })}
                />
            </label>

            <label className="block space-y-1.5">
                <span className="text-sm font-medium text-[var(--foreground)]">Penjelasan Penggunaan *</span>
                <textarea
                    required
                    rows={4}
                    placeholder="Jelaskan aturan pakai, nuansa, dan perbedaan dengan partikel lain..."
                    className={fieldClass}
                    value={data.explanation}
                    onChange={(event) => updateData({ explanation: event.target.value })}
                />
            </label>

            <div className="space-y-2 border-t border-[var(--admin-divider)] pt-4">
                <div>
                    <h3 className="text-sm font-semibold text-[var(--foreground)]">Bank Soal & Contoh Kalimat</h3>
                    <p className="text-xs text-[var(--admin-muted)]">
                        Gunakan tanda kurung <code className="rounded bg-[var(--admin-control)] px-1 py-0.5">( )</code> sebagai bagian rumpang pada soal latihan partikel.
                    </p>
                </div>
                <DynamicObjectList
                    label="Kalimat Soal"
                    addLabel="Tambah Kalimat Soal"
                    fields={sentenceFields}
                    value={data.sentences}
                    onChange={(sentences) => updateData({ sentences })}
                />
            </div>
        </AdminFormShell>
    );
}
