export default function KanjiLevelLoading() {
    return (
        <main
            aria-label="Memuat daftar kanji"
            aria-busy="true"
            className="washi-texture min-h-screen bg-[var(--background)] text-[var(--foreground)]"
        >
            <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
                <div className="mb-6 h-4 w-36 animate-pulse rounded bg-[var(--border-color)]" />
                <div className="mb-8 flex min-h-56 flex-col items-center justify-center border-b border-[var(--border-color)] pb-8 text-center">
                    <div className="relative mb-5 flex h-20 w-20 items-center justify-center">
                        <span className="kanji-loading-ring absolute inset-0 rounded-full border-2 border-accent-blue/20 border-t-accent-blue" />
                        <span className="kanji-loading-glyph font-japanese text-5xl font-black text-accent-blue" aria-hidden="true">漢</span>
                    </div>
                    <p className="text-sm font-black tracking-wide text-[var(--foreground)]">Menyiapkan kanji untukmu</p>
                    <p className="mt-1 text-xs text-gray-500">Menyusun daftar dan cara bacanya...</p>
                    <div className="kanji-loading-track mt-5 h-1.5 w-48 overflow-hidden rounded-full bg-accent-blue/10">
                        <span className="kanji-loading-progress block h-full w-2/5 rounded-full bg-accent-blue" />
                    </div>
                </div>
                <div className="mb-6 h-12 animate-pulse rounded-xl bg-[var(--card-bg)]" aria-hidden="true" />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-hidden="true">
                    {Array.from({ length: 8 }, (_, index) => (
                        <div
                            key={index}
                            className="h-52 animate-pulse rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)]"
                        />
                    ))}
                </div>
            </div>
        </main>
    );
}
