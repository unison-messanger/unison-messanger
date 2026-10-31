import { type FC } from 'react';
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
    disabled?: boolean;
}

export const AvatarPicker: FC<AvatarPickerProps> = ({
    value,
    firstName,
    lastName,
    gradient,
    onChange,
    disabled = false,
}) => {
    const { t } = useTranslation();

    const handleFileSelect = async (file: File) => {
        try {
            const dataUrl = await fileToAvatarDataUrl(file);
            onChange(dataUrl);
        } catch {
            // Ignore invalid or unsupported images.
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
            onClear={() => onChange(null)}
        />
    );
};
