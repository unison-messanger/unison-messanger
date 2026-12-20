import { useState, type FC } from 'react';
import { useUiKitConfig, type UiKitAssetUrlResolver } from '../../config';
import type { IconProps } from '../../lib/icons/types';
import ICON_PATHS from './iconPaths.json';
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
    const [failedSource, setFailedSource] = useState<string>();
    const source = resolveAssetUrl && iconAssetUrl(name, 'light', resolveAssetUrl);

    return (
        <span
            className={[styles.wrap, className].filter(Boolean).join(' ')}
            style={{ width, height }}
        >
            {resolveAssetUrl && source && source !== failedSource ? (
                <picture>
                    <source
                        media="(prefers-color-scheme: dark)"
                        srcSet={iconAssetUrl(name, 'dark', resolveAssetUrl)}
                    />
                    <img
                        src={source}
                        onError={() => setFailedSource(source)}
                        alt=""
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
