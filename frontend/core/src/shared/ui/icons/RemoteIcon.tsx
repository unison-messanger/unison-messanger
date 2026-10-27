import { FC } from 'react';
import { mediaFileUrl } from '@/shared/config/staticAssets';
import type { IconProps } from './types';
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

interface RemoteIconProps extends IconProps {
    name: RemoteIconName;
}

export function iconAssetUrl(name: RemoteIconName, theme: 'light' | 'dark') {
    return mediaFileUrl(`bdui/icons/${name}-${theme}.svg`);
}

export const RemoteIcon: FC<RemoteIconProps> = ({
    name,
    className,
    width = 24,
    height = 24,
}) => {
    return (
        <span
            className={[styles.wrap, className].filter(Boolean).join(' ')}
            style={{ width, height }}
        >
            <picture>
                <source
                    media="(prefers-color-scheme: dark)"
                    srcSet={iconAssetUrl(name, 'dark')}
                />
                <img
                    src={iconAssetUrl(name, 'light')}
                    alt={name}
                    aria-hidden="true"
                    draggable={false}
                />
            </picture>
        </span>
    );
}
