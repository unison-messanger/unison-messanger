import { useId, type FC } from 'react';
import type { ReactionEmojiProps } from '../../lib/reactions/types';
import styles from './MonkeyReaction.module.css';

export const MonkeyReaction: FC<ReactionEmojiProps> = ({
    size = 32,
    className,
    animated = true,
    label,
}) => {
    const uid = useId().replace(/:/g, '');
    const furId = `monkey-fur-${uid}`;
    const faceId = `monkey-face-${uid}`;
    const handId = `monkey-hand-${uid}`;

    return (
        <span
            className={[styles.root, className].filter(Boolean).join(' ')}
            style={{ width: size, height: size }}
            role={label ? 'img' : undefined}
            aria-label={label || undefined}
            aria-hidden={label ? undefined : true}
        >
            <svg
                viewBox="0 0 64 64"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                className={animated ? styles.monkeyAppear : undefined}
            >
                <defs>
                    <radialGradient
                        id={furId}
                        cx="27"
                        cy="22"
                        r="34"
                        gradientUnits="userSpaceOnUse"
                    >
                        <stop stopColor="#B97836" />
                        <stop offset="0.55" stopColor="#875020" />
                        <stop offset="1" stopColor="#553017" />
                    </radialGradient>
                    <radialGradient
                        id={faceId}
                        cx="31"
                        cy="38"
                        r="20"
                        gradientUnits="userSpaceOnUse"
                    >
                        <stop stopColor="#F6D3A5" />
                        <stop offset="1" stopColor="#D89E65" />
                    </radialGradient>
                    <linearGradient
                        id={handId}
                        x1="14"
                        y1="20"
                        x2="49"
                        y2="46"
                        gradientUnits="userSpaceOnUse"
                    >
                        <stop stopColor="#F2C996" />
                        <stop offset="1" stopColor="#CC8D50" />
                    </linearGradient>
                </defs>

                {/* Head turns left → right → center */}
                <g className={animated ? styles.monkeyHead : undefined}>
                    <ellipse cx="9.5" cy="31" rx="9" ry="11" fill={`url(#${furId})`} />
                    <ellipse cx="10.5" cy="31" rx="4.8" ry="6.2" fill="#D79E67" />
                    <ellipse cx="54.5" cy="31" rx="9" ry="11" fill={`url(#${furId})`} />
                    <ellipse cx="53.5" cy="31" rx="4.8" ry="6.2" fill="#D79E67" />
                    <circle cx="32" cy="31.5" r="22" fill={`url(#${furId})`} />

                    {/* Face patch with visible eyes */}
                    <ellipse cx="23" cy="30" rx="8" ry="9" fill={`url(#${faceId})`} />
                    <ellipse cx="41" cy="30" rx="8" ry="9" fill={`url(#${faceId})`} />
                    <ellipse cx="32" cy="42" rx="14" ry="12" fill={`url(#${faceId})`} />

                    <ellipse cx="23" cy="30" rx="2.8" ry="3.4" fill="#3A2412" />
                    <ellipse cx="41" cy="30" rx="2.8" ry="3.4" fill="#3A2412" />
                    <circle cx="23.9" cy="28.8" r="0.95" fill="#fff" />
                    <circle cx="41.9" cy="28.8" r="0.95" fill="#fff" />

                    <ellipse cx="28.5" cy="42" rx="2" ry="2.5" fill="#65401F" />
                    <ellipse cx="35.5" cy="42" rx="2" ry="2.5" fill="#65401F" />
                    <path
                        d="M26 48c1.8 2.8 4.2 4 6 4s4.2-1.2 6-4"
                        fill="none"
                        stroke="#65401F"
                        strokeWidth="2"
                        strokeLinecap="round"
                    />
                </g>

                {/* Hands rise and cover the eyes */}
                <g className={animated ? styles.monkeyHands : undefined}>
                    <path
                        d="M3.5 58c2.7-10.5 6.5-18.5 12-24l8 8.5C18.5 47.5 16 53 15 60Z"
                        fill={`url(#${furId})`}
                    />
                    <path
                        d="M60.5 58c-2.7-10.5-6.5-18.5-12-24l-8 8.5C45.5 47.5 48 53 49 60Z"
                        fill={`url(#${furId})`}
                    />

                    <path
                        d="M7.5 37.5c-1.7-2.2-1.2-5.1 1.1-6.6 1.2-.8 2.7-.9 4-.4l-1.2-3.2c-.9-2.4.2-5.1 2.5-6 1.8-.7 3.8-.2 5 1.2-.1-2.4 1.7-4.5 4.2-4.6 2.4-.1 4.5 1.7 4.7 4.1l.5 4.4c.9-1.5 2.7-2.3 4.5-1.7 2.3.8 3.5 3.3 2.7 5.6l-1.8 5.3c-1.5 4.5-5.7 7.6-10.5 7.6h-5.7c-4 0-7.7-1.9-10-5.1Z"
                        fill={`url(#${handId})`}
                        stroke="#B87840"
                        strokeWidth="0.8"
                        strokeLinejoin="round"
                    />
                    <path
                        d="M56.5 37.5c1.7-2.2 1.2-5.1-1.1-6.6-1.2-.8-2.7-.9-4-.4l1.2-3.2c.9-2.4-.2-5.1-2.5-6-1.8-.7-3.8-.2-5 1.2.1-2.4-1.7-4.5-4.2-4.6-2.4-.1-4.5 1.7-4.7 4.1l-.5 4.4c-.9-1.5-2.7-2.3-4.5-1.7-2.3.8-3.5 3.3-2.7 5.6l1.8 5.3c1.5 4.5 5.7 7.6 10.5 7.6h5.7c4 0 7.7-1.9 10-5.1Z"
                        fill={`url(#${handId})`}
                        stroke="#B87840"
                        strokeWidth="0.8"
                        strokeLinejoin="round"
                    />

                    <path
                        d="m13 30.5 4.5 7.5M19 22.5l2.5 14.2M27.8 22l-.5 14.2M51 30.5 46.5 38M45 22.5l-2.5 14.2M36.2 22l.5 14.2"
                        fill="none"
                        stroke="#B87840"
                        strokeWidth="1.15"
                        strokeLinecap="round"
                        opacity="0.7"
                    />
                    <ellipse cx="20.5" cy="32.5" rx="5.2" ry="4" fill="#F8D7AD" opacity="0.35" />
                    <ellipse cx="43.5" cy="32.5" rx="5.2" ry="4" fill="#F8D7AD" opacity="0.35" />
                </g>
            </svg>
        </span>
    );
}
