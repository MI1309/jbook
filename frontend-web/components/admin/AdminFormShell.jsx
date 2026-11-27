'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import AdminPageHeader from '@/components/admin/AdminPageHeader';
import { AdminErrorState } from '@/components/admin/AdminFeedback';
import ConfirmationModal from '@/components/common/ConfirmationModal';

export default function AdminFormShell({
    title,
    description,
    breadcrumbs = [],
    backHref,
    onSubmit,
    saving,
    error,
    children,
    submitLabel = 'Simpan perubahan',
    isDirty = false,
}) {
    const router = useRouter();
    const [confirmLeave, setConfirmLeave] = useState(false);

    const handleCancel = () => {
        if (isDirty && !saving) {
            setConfirmLeave(true);
            return;
        }
        router.push(backHref);
    };

    return (
        <div className="mx-auto max-w-4xl space-y-6">
            <AdminPageHeader title={title} description={description} breadcrumbs={breadcrumbs} />
            {error && <AdminErrorState title="Formulir belum tersimpan" message={error} />}
            <form onSubmit={onSubmit} className="admin-surface overflow-hidden rounded-xl border">
                <div className="space-y-5 p-5 sm:p-7">{children}</div>
                <div className="flex flex-col-reverse gap-3 border-t border-[var(--admin-divider)] p-5 sm:flex-row sm:justify-end sm:px-7">
                    <button
                        type="button"
                        onClick={handleCancel}
                        className="rounded-lg border border-[var(--admin-divider)] px-5 py-2.5 text-center text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--admin-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent-blue)]"
                    >
                        Batal
                    </button>
                    <button
                        type="submit"
                        disabled={saving}
                        className="rounded-lg bg-[var(--brand-red)] px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-red)]"
                    >
                        {saving ? 'Menyimpan...' : submitLabel}
                    </button>
                </div>
            </form>
            <ConfirmationModal
                isOpen={confirmLeave}
                onClose={() => setConfirmLeave(false)}
                onConfirm={() => {
                    setConfirmLeave(false);
                    router.push(backHref);
                }}
                title="Buang perubahan?"
                message="Perubahan yang belum disimpan akan hilang. Yakin ingin keluar dari formulir ini?"
                confirmText="Keluar"
                cancelText="Lanjutkan edit"
                type="danger"
            />
        </div>
    );
}