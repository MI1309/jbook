const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://jbook-five.vercel.app';

export default function robots() {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin/', '/private/', '/api/', '/kanji/', '/bunpo/', '/kotoba/', '/profile/', '/dashboard/', '/tts/', '/practice/'],
      },
      {
        userAgent: 'Googlebot',
        allow: '/',
        disallow: ['/admin/', '/api/', '/kanji/', '/bunpo/', '/kotoba/', '/profile/', '/dashboard/'],
      },
      {
        userAgent: 'bingbot',
        allow: '/',
        disallow: ['/admin/', '/api/', '/kanji/', '/bunpo/', '/kotoba/', '/profile/', '/dashboard/'],
      },
      {
        userAgent: 'anthropic-bot',
        allow: '/',
        disallow: ['/admin/', '/api/', '/kanji/', '/bunpo/', '/kotoba/', '/profile/', '/dashboard/'],
      },
      {
        userAgent: 'PerplexityBot',
        allow: '/',
        disallow: ['/admin/', '/api/', '/kanji/', '/bunpo/', '/kotoba/', '/profile/', '/dashboard/'],
      },
      {
        userAgent: 'Google-Extended',
        allow: '/',
        disallow: ['/admin/', '/api/', '/kanji/', '/bunpo/', '/kotoba/', '/profile/', '/dashboard/'],
      },
      {
        userAgent: 'Bytespider',
        allow: '/',
        disallow: ['/admin/', '/api/', '/kanji/', '/bunpo/', '/kotoba/', '/profile/', '/dashboard/'],
      },
      {
        userAgent: 'Diffbot',
        allow: '/',
        disallow: ['/admin/', '/api/', '/kanji/', '/bunpo/', '/kotoba/', '/profile/', '/dashboard/'],
      },
      {
        userAgent: 'DuckDuckBot',
        allow: '/',
        disallow: ['/admin/', '/api/', '/kanji/', '/bunpo/', '/kotoba/', '/profile/', '/dashboard/'],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}
