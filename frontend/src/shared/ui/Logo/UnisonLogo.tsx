import { mediaFileUrl, STATIC_ASSET_KEYS } from '@/shared/config/staticAssets';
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
        <picture>
            <source
                media="(prefers-color-scheme: dark)"
                srcSet={mediaFileUrl(STATIC_ASSET_KEYS.logoDark)}
            />
            <img
                className={[styles.logo, className].filter(Boolean).join(' ')}
                src={mediaFileUrl(STATIC_ASSET_KEYS.logoLight)}
                width={size}
                height={size}
                alt={title}
            />
        </picture>
    );
};
