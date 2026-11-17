import { useId, type FC } from 'react';
import type { ReactionEmojiProps } from '../../lib/reactions/types';
import styles from './ClownReaction.module.css';

export const ClownReaction: FC<ReactionEmojiProps> = ({
    size = 32,
    className,
    animated = true,
    label,
}) => {
    const uid = useId().replace(/:/g, '');
    const faceId = `clown-face-${uid}`;
    const noseId = `clown-nose-${uid}`;
    const lipsId = `clown-lips-${uid}`;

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
                className={animated ? styles.clownAppear : undefined}
            >
                <defs>
                    <radialGradient
                        id={faceId}
                        cx="27"
                        cy="27"
                        r="28"
                        gradientUnits="userSpaceOnUse"
                    >
                        <stop stopColor="#FFFFFF" />
                        <stop offset="0.7" stopColor="#FFF7ED" />
                        <stop offset="1" stopColor="#E8D8C7" />
                    </radialGradient>
                    <radialGradient
                        id={noseId}
                        cx="29"
                        cy="34"
                        r="8"
                        gradientUnits="userSpaceOnUse"
                    >
                        <stop stopColor="#FF7B82" />
                        <stop offset="0.5" stopColor="#F33B45" />
                        <stop offset="1" stopColor="#C91828" />
                    </radialGradient>
                    <linearGradient
                        id={lipsId}
                        x1="22"
                        y1="45"
                        x2="42"
                        y2="56"
                        gradientUnits="userSpaceOnUse"
                    >
                        <stop stopColor="#FF5263" />
                        <stop offset="1" stopColor="#D4142D" />
                    </linearGradient>
                </defs>

                {/* Colorful curly hair behind the face. */}
                <circle cx="9" cy="26" r="9" fill="#E9333F" />
                <circle cx="11" cy="16" r="8" fill="#F48222" />
                <circle cx="19" cy="10" r="8" fill="#F8C51C" />
                <circle cx="29" cy="8" r="8" fill="#42B963" />
                <circle cx="39" cy="9" r="8" fill="#28A7DE" />
                <circle cx="49" cy="14" r="8.5" fill="#7564D8" />
                <circle cx="55" cy="24" r="9" fill="#E43E91" />
                <circle cx="56" cy="35" r="8" fill="#E9333F" />
                <circle cx="8" cy="37" r="8" fill="#28A7DE" />

                {/* White clown makeup. */}
                <circle
                    cx="32"
                    cy="34"
                    r="21"
                    fill={`url(#${faceId})`}
                    stroke="#DCCBBB"
                    strokeWidth="0.8"
                />

                {/* Blue diamond eye makeup. */}
                <path
                    d="M15.5 31.5 23.5 22l7.5 9.5-7.5 10Z"
                    fill="#36A9E1"
                />
                <path
                    d="m33 31.5 7.5-9.5 8 9.5-8 10Z"
                    fill="#36A9E1"
                />

                {/* Eyes and highlights. */}
                <ellipse cx="23.5" cy="32" rx="3.5" ry="4.6" fill="#25211F" />
                <ellipse cx="40.5" cy="32" rx="3.5" ry="4.6" fill="#25211F" />
                <circle cx="24.6" cy="30.5" r="1.15" fill="#FFFFFF" />
                <circle cx="41.6" cy="30.5" r="1.15" fill="#FFFFFF" />

                {/* Red nose ball drops onto the face. */}
                <g className={animated ? styles.clownNose : undefined}>
                    <circle cx="32" cy="39.5" r="6.6" fill={`url(#${noseId})`} />
                    <ellipse
                        cx="29.8"
                        cy="37.2"
                        rx="2.1"
                        ry="1.5"
                        fill="#FFC7CA"
                        opacity="0.9"
                    />
                </g>

                {/* Red lips surrounding a broad white smile. */}
                <path
                    d="M19.5 46.5C23 45 26.5 46 32 46s9-1 12.5.5C42.8 54.3 37.5 58 32 58s-10.8-3.7-12.5-11.5Z"
                    fill={`url(#${lipsId})`}
                />
                <path
                    d="M23.5 49c2.8.6 5.3.6 8.5.6s5.7 0 8.5-.6c-1.9 3.7-5 5.3-8.5 5.3s-6.6-1.6-8.5-5.3Z"
                    fill="#FFFFFF"
                />
                <path
                    d="M25.2 53.5c2 1.8 4.3 2.6 6.8 2.6s4.8-.8 6.8-2.6c-2.1 2.8-4.3 3.7-6.8 3.7s-4.7-.9-6.8-3.7Z"
                    fill="#A50F25"
                />
            </svg>
        </span>
    );
}
