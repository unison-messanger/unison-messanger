import type { SVGProps } from 'react';
import styles from './Search.module.css';

export function Search({ className, ...props }: SVGProps<SVGSVGElement>) {
    return (
        <svg
            className={[styles.icon, className].filter(Boolean).join(' ')}
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            {...props}
        >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
        </svg>
    );
}
