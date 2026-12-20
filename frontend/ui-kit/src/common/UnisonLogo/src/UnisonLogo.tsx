import logoLightUrl from '../../assets/logo/unison-logo-light.svg';
import logoDarkUrl from '../../assets/logo/unison-logo-dark.svg';
import { useUiKitConfig } from '../../config';
import styles from './UnisonLogo.module.css';
import { type FC } from 'react';

export interface UnisonLogoProps {
    className?: string;
    size?: number;
    title?: string;
    image?: { light: string; dark: string };
}

export const UnisonLogo: FC<UnisonLogoProps> = ({
    className,
    size = 64,
    title = 'STREAM',
    image,
}) => {
    const { resolveAssetUrl } = useUiKitConfig();
    const lightUrl = image?.light ?? resolveAssetUrl?.('bdui/logo/unison-logo-light.svg') ?? logoLightUrl;
    const darkUrl = image?.dark ?? resolveAssetUrl?.('bdui/logo/unison-logo-dark.svg') ?? logoDarkUrl;

    return (
        <picture>
            <source
                media="(prefers-color-scheme: dark)"
                srcSet={darkUrl}
            />
            <img
                className={[styles.logo, className].filter(Boolean).join(' ')}
                src={lightUrl}
                width={size}
                height={size}
                alt={title}
            />
        </picture>
    );
};
