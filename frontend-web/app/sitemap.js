import { BUNPO_LEVELS } from '@/data/bunpoLevels';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://jbook-five.vercel.app';

export default async function sitemap() {
  const today = new Date().toISOString();

  const staticPages = [
    {
      url: BASE_URL,
      lastModified: today,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${BASE_URL}/kanji`,
      lastModified: today,
      changeFrequency: 'weekly',
      priority: 0.95,
    },
    {
      url: `${BASE_URL}/bunpo`,
      lastModified: today,
      changeFrequency: 'weekly',
      priority: 0.95,
    },
    ...BUNPO_LEVELS.map(({ level }) => ({
      url: `${BASE_URL}/bunpo/${level}`,
      lastModified: today,
      changeFrequency: 'weekly',
      priority: 0.85,
    })),
    {
      url: `${BASE_URL}/kotoba`,
      lastModified: today,
      changeFrequency: 'weekly',
      priority: 0.95,
    },
    {
      url: `${BASE_URL}/kana`,
      lastModified: today,
      changeFrequency: 'monthly',
      priority: 0.85,
    },
    {
      url: `${BASE_URL}/tts`,
      lastModified: today,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/practice`,
      lastModified: today,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
  ];

  return staticPages;
}
