import { useId, type FC } from 'react';
import type { ReactionEmojiProps } from '../../lib/reactions/types';
import styles from './LaughReaction.module.css';

export const LaughReaction: FC<ReactionEmojiProps> = ({
    size = 32,
    className,
    animated = true,
    label,
}) => {
    const uid = useId().replace(/:/g, '');
    const faceId = `laughFace-${uid}`;
    const tearId = `laughTear-${uid}`;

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
                    <radialGradient id={tearId} cx="40%" cy="30%" r="70%">
                        <stop stopColor="#7DD3FC" />
                        <stop offset="1" stopColor="#0EA5E9" />
                    </radialGradient>
                </defs>

                <circle cx="32" cy="32" r="22" fill={`url(#${faceId})`} />

                {/* squinting happy eyes */}
                <path
                    d="M16.5 29c3.2-5.5 9-8.2 12.2-5"
                    fill="none"
                    stroke="#3D2B1F"
                    strokeWidth="3"
                    strokeLinecap="round"
                />
                <path
                    d="M35.3 24c3.2-3.2 9-.5 12.2 5"
                    fill="none"
                    stroke="#3D2B1F"
                    strokeWidth="3"
                    strokeLinecap="round"
                />

                {/* open laughing mouth */}
                <path d="M17 37c2.8 11.5 10 16.5 15 16.5S44.2 48.5 47 37H17Z" fill="#3D2B1F" />
                <path d="M20.5 37c2.2 7.2 7 10.8 11.5 10.8S40.3 44.2 42.5 37" fill="#E74C3C" />
                <path d="M24 37c1.5 3.2 4.4 4.6 8 4.6s6.5-1.4 8-4.6" fill="#F5A9A0" />

                {/* joy tears */}
                <g className={animated ? `${styles.appearSoft} ${styles.appearDelay1}` : undefined}>
                    <path
                        d="M9.5 31c0 5.8 3.8 10 7.5 10s5.2-2.8 5.2-7C22.2 28.5 15.5 24.8 9.5 31Z"
                        fill={`url(#${tearId})`}
                    />
                    <ellipse cx="13.8" cy="33" rx="1.4" ry="1.8" fill="#E0F2FE" opacity="0.85" />
                </g>
                <g className={animated ? `${styles.appearSoft} ${styles.appearDelay2}` : undefined}>
                    <path
                        d="M54.5 31c0 5.8-3.8 10-7.5 10s-5.2-2.8-5.2-7C41.8 28.5 48.5 24.8 54.5 31Z"
                        fill={`url(#${tearId})`}
                    />
                    <ellipse cx="50.2" cy="33" rx="1.4" ry="1.8" fill="#E0F2FE" opacity="0.85" />
                </g>
            </svg>
        </span>
    );
}
