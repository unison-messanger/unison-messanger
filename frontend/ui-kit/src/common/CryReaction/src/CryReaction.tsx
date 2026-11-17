import { useId, type FC } from 'react';
import type { ReactionEmojiProps } from '../../lib/reactions/types';
import styles from './CryReaction.module.css';

export const CryReaction: FC<ReactionEmojiProps> = ({
    size = 32,
    className,
    animated = true,
    label,
}) => {
    const uid = useId().replace(/:/g, '');
    const faceId = `cryFace-${uid}`;
    const tearId = `cryTear-${uid}`;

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
                    <radialGradient id={faceId} cx="28" cy="24" r="28" gradientUnits="userSpaceOnUse">
                        <stop stopColor="#FFE566" />
                        <stop offset="0.55" stopColor="#FFCC33" />
                        <stop offset="1" stopColor="#F5A623" />
                    </radialGradient>
                    <radialGradient id={tearId} cx="40%" cy="25%" r="70%">
                        <stop stopColor="#7DD3FC" />
                        <stop offset="1" stopColor="#0EA5E9" />
                    </radialGradient>
                </defs>

                <circle cx="32" cy="32" r="22" fill={`url(#${faceId})`} />

                {/* Sad brows: outer ends lower, inner ends raised ( \ / ) */}
                <path
                    d="M17 28c2.8-4.5 8.5-5.8 12.5-2.2"
                    fill="none"
                    stroke="#3D2B1F"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                />
                <path
                    d="M34.5 25.8c4-3.6 9.7-2.3 12.5 2.2"
                    fill="none"
                    stroke="#3D2B1F"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                />

                {/* Soft watery eyes */}
                <ellipse cx="23" cy="33" rx="3.4" ry="4" fill="#3D2B1F" />
                <ellipse cx="41" cy="33" rx="3.4" ry="4" fill="#3D2B1F" />
                <circle cx="24.2" cy="31.5" r="1.1" fill="#fff" />
                <circle cx="42.2" cy="31.5" r="1.1" fill="#fff" />
                <circle cx="22" cy="34.2" r="0.55" fill="#fff" opacity="0.55" />
                <circle cx="40" cy="34.2" r="0.55" fill="#fff" opacity="0.55" />

                {/* Small gentle frown */}
                <path
                    d="M26 47.5c1.6-2.8 3.8-4 6-4s4.4 1.2 6 4"
                    fill="none"
                    stroke="#3D2B1F"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                />

                {/* Tears */}
                <g className={animated ? `${styles.appearSoft} ${styles.appearDelay1}` : undefined}>
                    <path
                        d="M18.5 38c0 5 3 8.8 6 8.8s4.5-2.8 4.5-6.5c0-4-5.5-7.5-10.5-2.3Z"
                        fill={`url(#${tearId})`}
                    />
                    <ellipse cx="22.2" cy="40.5" rx="1.2" ry="1.5" fill="#E0F2FE" opacity="0.8" />
                </g>
                <g className={animated ? `${styles.appearSoft} ${styles.appearDelay2}` : undefined}>
                    <path
                        d="M45.5 38c0 5-3 8.8-6 8.8s-4.5-2.8-4.5-6.5c0-4 5.5-7.5 10.5-2.3Z"
                        fill={`url(#${tearId})`}
                    />
                    <ellipse cx="41.8" cy="40.5" rx="1.2" ry="1.5" fill="#E0F2FE" opacity="0.8" />
                </g>
            </svg>
        </span>
    );
}
