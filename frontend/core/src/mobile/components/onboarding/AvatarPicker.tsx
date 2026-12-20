import { type FC } from 'react';
import { isValidAvatar } from '@/entities/user/api/avatarFile';
import {
    getAvatarInitials,
    type AvatarGradient,
} from '@/features/onboarding/lib/createLetterAvatarDataUrl';
import { fileToAvatarDataUrl } from '@/features/onboarding/lib/fileToAvatarDataUrl';
import { useTranslation } from '@/shared/i18n';
import { AvatarPicker as AvatarPickerView } from '@unison-messanger/ui-kit';

interface AvatarPickerProps {
    value: string | null;
    firstName: string;
    lastName: string;
    gradient: AvatarGradient;
    onChange: (dataUrl: string | null) => void;
    onError: (message: string | null) => void;
    disabled?: boolean;
}

export const AvatarPicker: FC<AvatarPickerProps> = ({
    value,
    firstName,
    lastName,
    gradient,
    onChange,
    onError,
    disabled = false,
}) => {
    const { t } = useTranslation();

    const handleFileSelect = async (file: File) => {
        if (!isValidAvatar(file)) {
            onError(t('messenger.profileInvalidAvatar'));
            return;
        }
        try {
            const dataUrl = await fileToAvatarDataUrl(file);
            onError(null);
            onChange(dataUrl);
        } catch {
            onError(t('messenger.profileInvalidAvatar'));
        }
    };

    return (
        <AvatarPickerView
            value={value}
            initials={getAvatarInitials(firstName, lastName)}
            gradient={gradient}
            chooseLabel={t('onboarding.chooseAvatar')}
            removeLabel={t('onboarding.removeAvatar')}
            disabled={disabled}
            onFileSelect={(file) => { void handleFileSelect(file); }}
            onClear={() => { onError(null); onChange(null); }}
        />
    );
};
