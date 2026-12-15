import { notFound, redirect } from 'next/navigation';
import { getKotobaCategory } from '@/components/kotoba/kotobaCategories';
import { findKotoba, getKotobaHref } from '@/lib/kotoba-route';

export async function generateMetadata({ params }) {
    const { level } = await params;
    const category = getKotobaCategory(level);
    if (category) {
        const title = `${category.name} — Kosakata Jepang | JBook`;
        return {
            title,
            description: category.description,
            alternates: { canonical: `/kotoba/type/${category.slug}` },
            openGraph: {
                title,
                description: category.description,
                url: `/kotoba/type/${category.slug}`,
                type: 'website',
            },
        };
    }

    try {
        const vocab = await findKotoba(level);
        if (!vocab) return { title: 'Kotoba Detail - JBook' };
        const canonical = getKotobaHref(vocab);
        const title = `${vocab.word} (${vocab.reading || '-'}) - ${vocab.meaning} - JBook`;
        const description = `Pelajari kosakata Jepang ${vocab.word} (${vocab.reading || '-'}). Arti: ${vocab.meaning}. Tipe kata: ${vocab.word_type || 'lain-lain'}. Tingkat JLPT N${vocab.jlpt_level}.`;

        return {
            title,
            description,
            alternates: { canonical },
            openGraph: { title: `Kotoba: ${vocab.word}`, description, url: canonical, type: 'article' },
        };
    } catch {
        return { title: 'Kotoba Detail - JBook' };
    }
}

export default async function KotobaLegacyRoute({ params, searchParams }) {
    const [{ level }, resolvedSearchParams] = await Promise.all([params, searchParams]);
    const category = getKotobaCategory(level);
    if (category) {
        const query = new URLSearchParams();
        ['search', 'level', 'page'].forEach((key) => {
            if (typeof resolvedSearchParams?.[key] === 'string') query.set(key, resolvedSearchParams[key]);
        });
        redirect(`/kotoba/type/${category.slug}${query.size ? `?${query}` : ''}`);
    }

    const vocab = await findKotoba(level);
    if (!vocab) notFound();
    redirect(getKotobaHref(vocab));
}