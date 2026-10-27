const DEFAULT_MEDIA_PUBLIC_URL = 'http://localhost:8081';

function readEnvUrl(...values: Array<string | undefined>): string | undefined {
    for (const value of values) {
        if (value) {
            return value.replace(/\/$/, '');
        }
    }

    return undefined;
}

export function getMediaPublicUrl(): string {
    return readEnvUrl(process.env.PUBLIC_MEDIA_URL) || DEFAULT_MEDIA_PUBLIC_URL;
}

export function mediaFileUrl(key: string): string {
    return `${getMediaPublicUrl()}/files/${key.replace(/^\/+/, '')}`;
}

export const STATIC_ASSET_KEYS = {
    faviconLight: 'bdui/favicon/favicon-light.svg',
    faviconDark: 'bdui/favicon/favicon-dark.svg',
    wallpaperLight: 'bdui/wallpapers/dense-rotated-doodle-wallpaper.svg',
    wallpaperDark: 'bdui/wallpapers/dense-rotated-doodle-wallpaper-dark.svg',
    logoLight: 'bdui/logo/unison-logo-light.svg',
    logoDark: 'bdui/logo/unison-logo-dark.svg',
} as const;

function upsertIconLink(attrs: { href: string; media?: string }) {
    const selector = attrs.media
        ? `link[rel="icon"][media="${attrs.media}"]`
        : 'link[rel="icon"]:not([media])';
    const existing = document.head.querySelector<HTMLLinkElement>(selector);
    const link = existing ?? document.createElement('link');

    link.rel = 'icon';
    link.type = 'image/svg+xml';
    link.href = attrs.href;

    if (attrs.media) {
        link.media = attrs.media;
    } else {
        link.removeAttribute('media');
    }

    if (!existing) {
        document.head.appendChild(link);
    }
}

export function applyRemoteStaticAssets() {
    if (typeof document === 'undefined') {
        return;
    }

    const root = document.documentElement;
    root.style.setProperty(
        '--chat-wallpaper-pattern-light',
        `url("${mediaFileUrl(STATIC_ASSET_KEYS.wallpaperLight)}")`,
    );
    root.style.setProperty(
        '--chat-wallpaper-pattern-dark',
        `url("${mediaFileUrl(STATIC_ASSET_KEYS.wallpaperDark)}")`,
    );

    upsertIconLink({ href: mediaFileUrl(STATIC_ASSET_KEYS.faviconLight) });
    upsertIconLink({
        href: mediaFileUrl(STATIC_ASSET_KEYS.faviconLight),
        media: '(prefers-color-scheme: light)',
    });
    upsertIconLink({
        href: mediaFileUrl(STATIC_ASSET_KEYS.faviconDark),
        media: '(prefers-color-scheme: dark)',
    });
}
