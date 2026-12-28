import JapaneseLoading from '@/components/common/JapaneseLoading';

export default function KanjiDetailLoading() {
    return (
        <main
            aria-label="Memuat detail kanji"
            aria-busy="true"
            className="washi-texture min-h-screen bg-[var(--background)] text-[var(--foreground)]"
        >
            <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
                <div className="mb-6 h-4 w-56 animate-pulse rounded bg-[var(--border-color)]" />
                <JapaneseLoading
                    label="Membuka pelajaran kanji"
                    description="Menyiapkan arti, bacaan, dan contoh..."
                    className="mb-8 min-h-52 w-full"
                />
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
