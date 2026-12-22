import type { ReactNode } from 'react';
import type { AvatarCarouselProps } from '../AvatarCarousel/src';
import type { SettingsMenuItem } from '../SettingsMenu/src';

export interface SettingsViewProps {
    title: string;
    backLabel: string;
    languageLabel: string;
    languageHint: string;
    languageOptions: { value: string; label: string }[];
    languageChangePending?: boolean;
    languageChangeError?: string;
    extraSections?: ReactNode;
    locale: string;
    onLocaleChange: (locale: string) => void;
    onBack: () => void;
    profile?: {
        displayName: string;
        username?: string;
        avatars: AvatarCarouselProps['avatars'];
        photosLabel: string;
        previousPhotoLabel: string;
        nextPhotoLabel: string;
        photoPositionLabel: string;
        editLabel: string;
        changePhotoLabel: string;
        onOpen?: () => void;
        onEdit?: () => void;
    };
    groups?: SettingsMenuItem[][];
    activeSection?: { id: string; title: string; content?: ReactNode } | null;
    onSectionChange?: (id: string) => void;
    logoutLabel?: string;
    logoutPending?: boolean;
    logoutError?: string;
    onLogout?: () => void;
}
