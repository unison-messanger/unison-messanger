import type { SVGProps } from 'react';
import styles from './Checks.module.css';

export function Checks({ className, ...props }: SVGProps<SVGSVGElement>) {
    return (
        <svg
            className={[styles.icon, className].filter(Boolean).join(' ')}
            xmlns="http://www.w3.org/2000/svg"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            {...props}
        >
            <path d="M18 6 7 17l-5-5" />
            <path d="m22 10-7.5 7.5L13 16" />
        </svg>
    );
}
