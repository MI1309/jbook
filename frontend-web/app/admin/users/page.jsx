import Link from 'next/link';
import { ArrowUpRight, Users } from 'lucide-react';
import AdminPageHeader from '@/components/admin/AdminPageHeader';

export default function AdminUsersPage() {
    return (
        <div className="mx-auto max-w-4xl space-y-6">
            <AdminPageHeader
                title="Users"
                description="Ringkasan akun pengguna JBook."
                breadcrumbs={[{ label: 'Users' }]}
            />
            <section className="admin-surface rounded-2xl border p-6 sm:p-8">
                <span className="flex size-11 items-center justify-center rounded-xl bg-[var(--accent-blue)]/10 text-[var(--accent-blue)]">
                    <Users size={20} aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-base font-semibold text-[var(--foreground)]">Direktori pengguna belum tersedia</h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--admin-muted)]">
                    Backend saat ini menyediakan jumlah pengguna pada statistik dashboard, tetapi belum menyediakan endpoint admin untuk membaca atau mengelola daftar akun.
                </p>
                <Link
                    href="/admin"
                    className="mt-5 inline-flex items-center gap-2 rounded-xl border border-[var(--admin-divider)] px-4 py-2.5 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--admin-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-red)]"
                >
                    Lihat statistik dashboard <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
            </section>
        </div>
    );
}