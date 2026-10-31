import { type FC } from 'react';
import { useUiKitConfig, type UiKitAssetUrlResolver } from '../../config';
import type { IconProps } from '../../lib/icons/types';
import styles from './RemoteIcon.module.css';

export type RemoteIconName =
    | 'bookmark'
    | 'check'
    | 'checks'
    | 'chevron-down'
    | 'chevron-left'
    | 'cross'
    | 'copy'
    | 'file'
    | 'image'
    | 'menu'
    | 'paper-plane'
    | 'paperclip'
    | 'reply'
    | 'search';

export interface RemoteIconProps extends IconProps {
    name: RemoteIconName;
}

const ICON_PATHS: Record<RemoteIconName, string> = {
    bookmark: 'M6 4h12v17l-6-4-6 4V4Z',
    check: 'm5 12 4 4L19 6',
    checks: 'm2 12 4 4L16 6m-5 10 10-10',
    'chevron-down': 'm6 9 6 6 6-6',
    'chevron-left': 'm15 6-6 6 6 6',
    cross: 'm6 6 12 12M18 6 6 18',
    copy: 'M9 9h12v12H9V9ZM15 5V3H3v12h2',
    file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Zm0 0v6h6',
    image: 'M3 3h18v18H3V3Zm0 14 5-5 4 4 4-6 5 7M8 7h.01',
    menu: 'M4 6h16M4 12h16M4 18h16',
    'paper-plane': 'm22 2-7 20-4-9-9-4 20-7Zm0 0L11 13',
    paperclip: 'm21 11-8 8a6 6 0 0 1-8.5-8.5l9-9a4 4 0 0 1 5.7 5.7l-9 9a2 2 0 0 1-2.8-2.8l8.5-8.5',
    reply: 'm9 5-7 7 7 7v-5h6a7 7 0 0 1 7 5v-3A9 9 0 0 0 13 7H9V5Z',
    search: 'M21 21l-5.2-5.2M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
};

export function iconAssetUrl(
    name: RemoteIconName,
    theme: 'light' | 'dark',
    resolveAssetUrl: UiKitAssetUrlResolver,
) {
    return resolveAssetUrl(`bdui/icons/${name}-${theme}.svg`);
}

export const RemoteIcon: FC<RemoteIconProps> = ({
    name,
    className,
    width = 24,
    height = 24,
}) => {
    const { resolveAssetUrl } = useUiKitConfig();

    return (
        <span
            className={[styles.wrap, className].filter(Boolean).join(' ')}
            style={{ width, height }}
        >
            {resolveAssetUrl ? (
                <picture>
                    <source
                        media="(prefers-color-scheme: dark)"
                        srcSet={iconAssetUrl(name, 'dark', resolveAssetUrl)}
                    />
                    <img
                        src={iconAssetUrl(name, 'light', resolveAssetUrl)}
                        alt={name}
                        aria-hidden="true"
                        draggable={false}
                    />
                </picture>
            ) : (
                <svg
                    width="100%"
                    height="100%"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d={ICON_PATHS[name]} />
                </svg>
            )}
        </span>
    );
};
