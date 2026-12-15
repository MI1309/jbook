import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import KotobaDetailUI from '@/components/kotoba/KotobaDetailUI';
import { findKotoba, getKotobaHref } from '@/lib/kotoba-route';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://jbook-five.vercel.app';

export async function generateMetadata({ params }) {
    const { level, slug } = await params;
    const levelNumber = /^n([1-5])$/i.test(level) ? Number(level.slice(1)) : null;
    const vocab = await findKotoba(slug, levelNumber);
    if (!vocab) return { title: 'Kotoba Detail - JBook' };

    return {
        title: `${vocab.word} (${vocab.reading || '-'}) - ${vocab.meaning} - JBook`,
        description: `Pelajari kosakata Jepang ${vocab.word} (${vocab.reading || '-'}). Arti: ${vocab.meaning}. Tipe kata: ${vocab.word_type || 'lain-lain'}. Tingkat JLPT N${vocab.jlpt_level}.`,
        keywords: ['kotoba', 'kosakata jepang', vocab.word, vocab.reading, vocab.meaning, `jlpt n${vocab.jlpt_level}`, vocab.word_type].filter(Boolean),
        alternates: { canonical: getKotobaHref(vocab) },
        openGraph: {
            title: `Kotoba: ${vocab.word}`,
            description: `${vocab.word} (${vocab.reading || '-'}) - ${vocab.meaning}`,
            url: `${BASE_URL}${getKotobaHref(vocab)}`,
            type: 'article',
        },
    };
}

export default async function KotobaSlugDetailPage({ params }) {
    const { level, slug } = await params;
    const levelNumber = /^n([1-5])$/i.test(level) ? Number(level.slice(1)) : null;
    if (!levelNumber) notFound();

    const vocab = await findKotoba(slug, levelNumber);
    if (!vocab) notFound();

    const canonicalHref = getKotobaHref(vocab);
    if (Number(vocab.jlpt_level) !== levelNumber) notFound();

    const jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'LearningResource',
        name: `Kotoba: ${vocab.word} - ${vocab.meaning}`,
        description: `Materi belajar kosakata Jepang ${vocab.word} (${vocab.reading || '-'}).`,
        educationalLevel: `JLPT N${vocab.jlpt_level}`,
        inLanguage: ['id', 'ja'],
        url: `${BASE_URL}${canonicalHref}`,
        learningResourceType: 'Vocabulary lesson',
        isPartOf: { '@type': 'WebSite', name: 'JBook', url: BASE_URL },
    };

    return (
        <>
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
            <Suspense fallback={<div className="flex min-h-screen items-center justify-center font-bold text-gray-400">🏮 Memuat...</div>}>
                <KotobaDetailUI vocab={vocab} />
            </Suspense>
        </>
    );
}
