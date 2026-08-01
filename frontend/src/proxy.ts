import { NextResponse, type NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
    const nonce = btoa(crypto.randomUUID());
    const development = process.env.NODE_ENV !== 'production';
    const csp = [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}'${development ? " 'unsafe-eval'" : ''}`,
        "style-src 'self' 'unsafe-inline'",
        `img-src 'self' blob: data:${development ? ' http://localhost:* https://localhost:*' : ''}`,
        "font-src 'self'",
        `connect-src 'self'${development ? ' http://localhost:* ws://localhost:*' : ''}`,
        "media-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
        'upgrade-insecure-requests',
    ].join('; ');

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-nonce', nonce);
    requestHeaders.set('Content-Security-Policy', csp);
    const response = NextResponse.next({ request: { headers: requestHeaders } });
    response.headers.set('Content-Security-Policy', csp);
    response.headers.set(
        'Content-Security-Policy-Report-Only',
        "require-trusted-types-for 'script'; trusted-types nextjs#bundler default",
    );
    response.headers.set('Referrer-Policy', 'no-referrer');
    response.headers.set('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    return response;
}

export const config = {
    matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
