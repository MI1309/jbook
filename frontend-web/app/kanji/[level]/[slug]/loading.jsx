export default function KanjiDetailLoading() {
    return (
        <main
            aria-label="Memuat detail kanji"
            aria-busy="true"
            className="washi-texture min-h-screen bg-[var(--background)] text-[var(--foreground)]"
        >
            <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
                <div className="mb-6 h-4 w-56 animate-pulse rounded bg-[var(--border-color)]" />
                <div className="mb-8 flex min-h-52 flex-col items-center justify-center text-center">
                    <div className="relative mb-4 flex h-20 w-20 items-center justify-center">
                        <span className="kanji-loading-ring absolute inset-0 rounded-full border-2 border-accent-green/20 border-t-accent-green" />
                        <span className="kanji-loading-glyph font-japanese text-5xl font-black text-accent-green" aria-hidden="true">学</span>
                    </div>
                    <p className="text-sm font-black tracking-wide text-[var(--foreground)]">Membuka pelajaran kanji</p>
                    <p className="mt-1 text-xs text-gray-500">Menyiapkan arti, bacaan, dan contoh...</p>
                    <div className="kanji-loading-track mt-5 h-1.5 w-48 overflow-hidden rounded-full bg-accent-green/10">
                        <span className="kanji-loading-progress block h-full w-2/5 rounded-full bg-accent-green" />
                    </div>
                </div>
                <div className="grid gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]" aria-hidden="true">
                    <div className="min-h-72 animate-pulse rounded-3xl border border-[var(--border-color)] bg-[var(--card-bg)]" />
                    <div className="space-y-5">
                        <div className="h-10 w-2/3 animate-pulse rounded-lg bg-[var(--border-color)]" />
                        <div className="h-28 animate-pulse rounded-2xl bg-[var(--card-bg)]" />
                        <div className="h-44 animate-pulse rounded-2xl bg-[var(--card-bg)]" />
                    </div>
                </div>
            </div>
        </main>
    );
}
