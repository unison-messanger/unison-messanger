import styles from './UnisonLogo.module.css';

interface UnisonLogoProps {
    className?: string;
    size?: number;
    title?: string;
}

export const UnisonLogo = ({
    className,
    size = 64,
    title = 'Unison',
}: UnisonLogoProps) => {
    return (
        <svg
            className={[styles.logo, className].filter(Boolean).join(' ')}
            width={size}
            height={size}
            viewBox="0 0 100 100"
            role="img"
            aria-label={title}
        >
            <title>{title}</title>
            {/* Squircle with speech-bubble cutout (negative space) */}
            <path
                className={styles.mark}
                fillRule="evenodd"
                clipRule="evenodd"
                d="
                    M28 6
                    H72
                    C84.15 6 94 15.85 94 28
                    V72
                    C94 84.15 84.15 94 72 94
                    H28
                    C15.85 94 6 84.15 6 72
                    V28
                    C6 15.85 15.85 6 28 6
                    Z
                    M30 28
                    H70
                    C74.42 28 78 31.58 78 36
                    V58
                    C78 62.42 74.42 66 70 66
                    H42
                    L28 78
                    V66
                    H30
                    C25.58 66 22 62.42 22 58
                    V36
                    C22 31.58 25.58 28 30 28
                    Z
                "
            />
        </svg>
    );
};
