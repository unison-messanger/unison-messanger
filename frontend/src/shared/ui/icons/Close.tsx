import type { SVGProps } from 'react';
import styles from './Close.module.css';

export function Close({ className, ...props }: SVGProps<SVGSVGElement>) {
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
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
        </svg>
    );
}
