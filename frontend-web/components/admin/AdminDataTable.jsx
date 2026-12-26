import Link from 'next/link';
import { Pencil, Trash2, Eye, ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import { AdminEmptyState, AdminSkeleton } from '@/components/admin/AdminFeedback';

export default function AdminDataTable({
    columns,
    rows,
    getRowId,
    loading,
    emptyTitle = 'Belum ada data',
    emptyMessage,
    onView,
    onEdit,
    onDelete,
    page,
    pages,
    onPageChange,
    sortKey,
    sortDir,
    onSort,
    caption,
}) {
    if (loading) return <div className="admin-data-table admin-surface overflow-hidden rounded-xl border"><AdminSkeleton rows={5} /></div>;
    if (!rows.length) return <div className="admin-data-table admin-surface rounded-xl border"><AdminEmptyState title={emptyTitle} message={emptyMessage} /></div>;

    const handleSort = (key) => {
        if (!onSort) return;
        if (sortKey === key) {
            onSort(key, sortDir === 'asc' ? 'desc' : 'asc');
        } else {
            onSort(key, 'asc');
        }
    };

    const actionFocusClass = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]';

    return (
        <div className="admin-data-table admin-surface overflow-hidden rounded-xl border">
            <div className="admin-data-table-scroll overflow-x-auto" tabIndex={caption ? 0 : undefined} aria-label={caption ? `Tabel ${caption}` : undefined}>
                <table className="admin-table min-w-full divide-y divide-[var(--admin-divider)]">
                    {caption && <caption className="sr-only">{caption}</caption>}
                    <thead className="admin-table-head">
                        <tr>
                            {columns.map((column) => {
                                const sortable = Boolean(column.sortable && onSort);
                                const isSorted = sortKey === column.key;
                                return (
                                    <th
                                        key={column.key}
                                        scope="col"
                                        aria-sort={isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
                                        className="admin-table-heading px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide"
                                    >
                                        {sortable ? (
                                            <button
                                                type="button"
                                                onClick={() => handleSort(column.key)}
                                                className="inline-flex items-center gap-1 rounded px-1 py-0.5 text-left transition-colors hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
                                            >
                                                <span>{column.label}</span>
                                                {isSorted ? (
                                                    sortDir === 'asc' ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />
                                                ) : (
                                                    <ChevronsUpDown size={14} className="opacity-45" aria-hidden="true" />
                                                )}
                                            </button>
                                        ) : (
                                            column.label
                                        )}
                                    </th>
                                );
                            })}
                            {(onView || onEdit || onDelete) && (
                                <th scope="col" className="admin-table-heading px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide">
                                    Aksi
                                </th>
                            )}
                        </tr>
                    </thead>
                    <tbody className="admin-table-body divide-y" role="rowgroup">
                        {rows.map((row) => (
                            <tr key={getRowId(row)} className="admin-table-row">
                                {columns.map((column, colIndex) => {
                                    const cellContent = column.render ? column.render(row) : row[column.key];
                                    if (colIndex === 0) {
                                        return (
                                            <th key={column.key} scope="row" className="max-w-xs px-4 py-3 text-left text-sm font-medium text-[var(--foreground)]">
                                                {cellContent}
                                            </th>
                                        );
                                    }
                                    return (
                                        <td key={column.key} className="max-w-xs px-4 py-3 text-sm text-[var(--foreground)]">
                                            {cellContent}
                                        </td>
                                    );
                                })}
                                {(onView || onEdit || onDelete) && (
                                    <td className="px-4 py-3">
                                        <div className="flex justify-end gap-1">
                                            {onView && (
                                                <Link
                                                    href={onView(row)}
                                                    aria-label={`Lihat ${row.label || getRowId(row)}`}
                                                    className={`rounded-lg p-2 text-[var(--admin-muted)] transition-colors hover:bg-[var(--admin-hover)] hover:text-[var(--foreground)] ${actionFocusClass}`}
                                                >
                                                    <Eye size={16} aria-hidden="true" />
                                                </Link>
                                            )}
                                            {onEdit && (
                                                <Link
                                                    href={onEdit(row)}
                                                    aria-label={`Edit ${row.label || getRowId(row)}`}
                                                    className={`rounded-lg p-2 text-[var(--accent-blue)] transition-colors hover:bg-[var(--accent-blue)]/10 ${actionFocusClass}`}
                                                >
                                                    <Pencil size={16} aria-hidden="true" />
                                                </Link>
                                            )}
                                            {onDelete && (
                                                <button
                                                    type="button"
                                                    onClick={() => onDelete(row)}
                                                    aria-label={`Hapus ${row.label || getRowId(row)}`}
                                                    className="rounded-lg p-2 text-[var(--admin-danger)] transition-colors hover:bg-[var(--admin-danger-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--admin-danger)]"
                                                >
                                                    <Trash2 size={16} aria-hidden="true" />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {pages > 1 && (
                <nav aria-label="Paginasi tabel" className="admin-data-table-pagination flex items-center justify-between border-t border-[var(--admin-divider)] px-4 py-3 text-sm">
                    <span className="text-[var(--admin-muted)]">Halaman {page} dari {pages}</span>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            disabled={page <= 1}
                            onClick={() => onPageChange(page - 1)}
                            className="rounded-lg border border-[var(--admin-divider)] px-3 py-1.5 transition-colors hover:bg-[var(--admin-hover)] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
                        >
                            Sebelumnya
                        </button>
                        <button
                            type="button"
                            disabled={page >= pages}
                            onClick={() => onPageChange(page + 1)}
                            className="rounded-lg border border-[var(--admin-divider)] px-3 py-1.5 transition-colors hover:bg-[var(--admin-hover)] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
                        >
                            Berikutnya
                        </button>
                    </div>
                </nav>
            )}
        </div>
    );
}