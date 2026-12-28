import { NextResponse } from 'next/server';
import { BUNPO_ID_TO_SLUG } from './data/bunpoIdToSlug';
import { getMaintenanceHtml } from './lib/maintenanceHtml';

export function middleware(request) {
    const { pathname, searchParams } = request.nextUrl;

    const isMaintenanceMode =
        process.env.MAINTENANCE_MODE === 'true' ||
        process.env.NEXT_PUBLIC_MAINTENANCE_MODE === 'true';

    const bypassSecret = process.env.MAINTENANCE_BYPASS_TOKEN || 'jbook-admin';

    // 1. Handle Admin Bypass via Query Parameter (?bypass=secret or ?bypass=clear)
    const automationUserAgent = /(?:curl|wget|python-requests|httpx|scrapy|aiohttp|go-http-client|node-fetch|undici|axios|postman|headlesschrome|phantomjs|libwww-perl)/i;
    const userAgent = request.headers.get('user-agent') || '';
    const isCatalogueRoute =
        pathname.startsWith('/api/content/') ||
        /^\/kanji\/(?!$)/.test(pathname) ||
        /^\/bunpo\/.+/.test(pathname) ||
        /^\/kotoba\/[^/]+/.test(pathname);

    if (isCatalogueRoute && (!userAgent || automationUserAgent.test(userAgent))) {
        return NextResponse.json(
            { error: 'Automated catalogue access is not allowed.' },
            {
                status: 403,
                headers: { 'Cache-Control': 'no-store, max-age=0', 'X-Robots-Tag': 'noindex, nofollow' },
            },
        );
    }

    const bypassParam = searchParams.get('bypass');
    if (bypassParam) {
        const cleanUrl = request.nextUrl.clone();
        cleanUrl.searchParams.delete('bypass');

        if (bypassParam === 'clear') {
            const res = NextResponse.redirect(cleanUrl);
            res.cookies.delete('jbook_maint_bypass');
            return res;
        }

        if (bypassParam === bypassSecret) {
            const res = NextResponse.redirect(cleanUrl);
            res.cookies.set('jbook_maint_bypass', bypassSecret, {
                path: '/',
                maxAge: 60 * 60 * 24, // 24 hours
                sameSite: 'lax',
                secure: process.env.NODE_ENV === 'production',
            });
            return res;
        }
    }

    const hasBypassCookie =
        request.cookies.get('jbook_maint_bypass')?.value === bypassSecret;

    // 2. Intercept if Maintenance Mode is active and request is not bypassed
    if (isMaintenanceMode && !hasBypassCookie) {
        // Return JSON 503 for API routes
        if (pathname.startsWith('/api/')) {
            return NextResponse.json(
                {
                    error: 'Service Unavailable',
                    message: 'JBook API sedang dalam pemeliharaan berkala. Silakan coba kembali nanti.',
                },
                {
                    status: 503,
                    headers: {
                        'Retry-After': '1800',
                        'Cache-Control': 'no-store, max-age=0',
                    },
                }
            );
        }

        // Return HTML 503 for all regular page routes
        return new NextResponse(getMaintenanceHtml(1800), {
            status: 503,
            headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Retry-After': '1800',
                'Cache-Control': 'no-store, max-age=0',
            },
        });
    }

    // 3. Guard /dashboard routes: unauthenticated visitors are redirected to home
    if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
        const hasAccessToken = Boolean(request.cookies.get('access_token')?.value);
        const hasRefreshToken = Boolean(request.cookies.get('refresh_token')?.value);
        if (!hasAccessToken && !hasRefreshToken) {
            return NextResponse.redirect(new URL('/', request.url));
        }
    }

    // 4. Normal Route Logic: Bunpo Legacy UUID Redirect
    if (pathname.startsWith('/bunpo/')) {
        const match = pathname.match(
            /^\/bunpo\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i
        );

        if (match) {
            const uuid = match[1].toLowerCase();
            const target = BUNPO_ID_TO_SLUG[uuid];
            const destination = target
                ? `/bunpo/${target.level}/${target.slug}`
                : '/bunpo';

            return NextResponse.redirect(new URL(destination, request.url), 301);
        }
    }

    const response = NextResponse.next();
    if (isCatalogueRoute) {
        response.headers.set('X-Robots-Tag', 'noindex, nofollow');
        response.headers.set('Cache-Control', 'no-store, max-age=0');
    }
    return response;
}

export const config = {
    matcher: [
        /*
         * Match all request paths except:
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico (favicon)
         * - static assets (.svg, .png, .jpg, .ico, .txt, .xml, etc.)
         */
        '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest)$).*)',
    ],
};
