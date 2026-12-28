import { Suspense } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import KotobaDetailUI from '@/components/kotoba/KotobaDetailUI';
import JapaneseLoading from '@/components/common/JapaneseLoading';
import { findKotoba, getKotobaHref, getKotobaSlug } from '@/lib/kotoba-route';
import { getKotobaCategory } from '@/components/kotoba/kotobaCategories';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://jbook-five.vercel.app';

function resolveReturnContext(value) {
    if (typeof value !== 'string' || value.length > 500) return null;

    try {
        const url = new URL(value, BASE_URL);
        if (url.origin !== new URL(BASE_URL).origin) return null;

        const match = url.pathname.match(/^\/kotoba\/type\/([a-z-]+)$/);
        const category = match ? getKotobaCategory(match[1]) : null;
        if (!category) return null;

        const query = new URLSearchParams();
        const level = url.searchParams.get('level');
        const page = Number.parseInt(url.searchParams.get('page'), 10);
        const search = url.searchParams.get('search')?.trim().slice(0, 100);
        if (level && /^[1-5]$/.test(level)) query.set('level', level);
        if (search) query.set('search', search);
        if (page > 1 && page < 10000) query.set('page', String(page));

        const href = `/kotoba/type/${category.slug}${query.size ? `?${query}` : ''}`;
        return { href, label: `${category.name}${level ? ` · N${level}` : ''}` };
    } catch {
        return null;
    }
}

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

export default async function KotobaSlugDetailPage({ params, searchParams }) {
    const [{ level, slug }, resolvedSearchParams] = await Promise.all([params, searchParams]);
    const levelNumber = /^n([1-5])$/i.test(level) ? Number(level.slice(1)) : null;
    if (!levelNumber) notFound();

    const vocab = await findKotoba(slug, levelNumber);
    if (!vocab) notFound();

    const canonicalHref = getKotobaHref(vocab);
    if (Number(vocab.jlpt_level) !== levelNumber) notFound();
    if (decodeURIComponent(slug) !== getKotobaSlug(vocab)) permanentRedirect(canonicalHref);
    const returnContext = resolveReturnContext(resolvedSearchParams?.from);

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
            <Suspense fallback={<JapaneseLoading label="Memuat kosakata..." description="Menyiapkan materi untukmu" className="min-h-screen px-4" />}>
                <KotobaDetailUI
                    vocab={vocab}
                    backHref={returnContext?.href}
                    backLabel={returnContext?.label}
                />
            </Suspense>
        </>
    );
}
