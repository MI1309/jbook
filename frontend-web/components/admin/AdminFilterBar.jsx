export default function AdminFilterBar({ children, onReset, activeCount = 0, className = '' }) {
    return (
        <div className={`admin-surface flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:flex-wrap sm:items-center ${className}`}>
            <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">{children}</div>
            {activeCount > 0 && (
                <span className="sr-only" aria-live="polite">
                    {activeCount} filter aktif
                </span>
            )}
            {onReset && <button type="button" onClick={onReset} className="shrink-0 rounded-lg border border-[var(--admin-divider)] px-3 py-2 text-sm text-[var(--admin-muted)] transition-colors hover:bg-[var(--admin-hover)] hover:text-[var(--foreground)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--brand-red)]">Reset filter</button>}
        </div>
    );
}