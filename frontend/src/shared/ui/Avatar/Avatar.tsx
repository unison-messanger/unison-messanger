import styles from './Avatar.module.css';

export interface AvatarProps {
    src?: string | null;
    /** Accessible label; also used for the letter fallback when `name` is omitted. */
    alt?: string;
    /** Display name for the letter fallback. */
    name?: string;
    size?: number;
    className?: string;
}

function getAvatarLetter(value: string): string {
    const trimmed = value.trim();
    return trimmed ? trimmed.charAt(0).toLocaleUpperCase() : '?';
}

export function Avatar({
    src,
    alt = '',
    name,
    size = 40,
    className,
}: AvatarProps) {
    const label = name || alt;
    const classes = [styles.root, className].filter(Boolean).join(' ');

    return (
        <div
            className={classes}
            style={{
                width: size,
                height: size,
                fontSize: Math.max(12, Math.round(size * 0.375)),
            }}
            aria-hidden={alt ? undefined : true}
            role={alt ? 'img' : undefined}
            aria-label={alt || undefined}
        >
            {src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={src} alt={alt} className={styles.image} />
            ) : (
                <span className={styles.fallback}>{getAvatarLetter(label)}</span>
            )}
        </div>
    );
}
