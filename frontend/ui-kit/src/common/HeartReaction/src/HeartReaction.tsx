import { useId, type FC } from 'react';
import type { ReactionEmojiProps } from '../../lib/reactions/types';
import styles from './HeartReaction.module.css';

export const HeartReaction: FC<ReactionEmojiProps> = ({
    size = 32,
    className,
    animated = true,
    label,
}) => {
    const uid = useId().replace(/:/g, '');
    const fillId = `heartFill-${uid}`;
    const glossId = `heartGloss-${uid}`;

    return (
        <span
            className={[styles.root, animated ? styles.appear : '', className]
                .filter(Boolean)
                .join(' ')}
            style={{ width: size, height: size }}
            role={label ? 'img' : undefined}
            aria-label={label || undefined}
            aria-hidden={label ? undefined : true}
        >
            <svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                <defs>
                    <linearGradient id={fillId} x1="12" y1="10" x2="52" y2="56" gradientUnits="userSpaceOnUse">
                        <stop stopColor="#FF6B81" />
                        <stop offset="0.45" stopColor="#FF2D55" />
                        <stop offset="1" stopColor="#D70015" />
                    </linearGradient>
                    <radialGradient id={glossId} cx="24" cy="22" r="14" gradientUnits="userSpaceOnUse">
                        <stop stopColor="#fff" stopOpacity="0.9" />
                        <stop offset="1" stopColor="#fff" stopOpacity="0" />
                    </radialGradient>
                </defs>
                <path
                    d="M32 55.2C30.4 55.2 29 54.5 28 53.3 19.2 43.4 8 34.6 8 23.8 8 15.6 14.2 10 21.6 10c4.2 0 8 2 10.4 5.2C34.4 12 38.2 10 42.4 10 49.8 10 56 15.6 56 23.8c0 10.8-11.2 19.6-20 29.5-1 1.2-2.4 1.9-4 1.9Z"
                    fill={`url(#${fillId})`}
                />
                <ellipse cx="22" cy="22" rx="7" ry="5.5" fill={`url(#${glossId})`} />
            </svg>
        </span>
    );
}
