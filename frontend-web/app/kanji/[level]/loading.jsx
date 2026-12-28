import JapaneseLoading from '@/components/common/JapaneseLoading';

export default function KanjiLevelLoading() {
    return (
        <main
            aria-label="Memuat daftar kanji"
            aria-busy="true"
            className="washi-texture min-h-screen bg-[var(--background)] text-[var(--foreground)]"
        >
            <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
                <div className="mb-6 h-4 w-36 animate-pulse rounded bg-[var(--border-color)]" />
                <JapaneseLoading
                    label="Menyiapkan kanji untukmu"
                    description="Menyusun daftar dan cara bacanya..."
                    className="mb-8 min-h-56 w-full border-b border-[var(--border-color)] pb-8"
                />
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
