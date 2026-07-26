'use client';

import Image from 'next/image';
import { useRef, type CSSProperties, type MouseEvent } from 'react';
import {
    getAvatarInitials,
    type AvatarGradient,
} from '@/features/onboarding/lib/createLetterAvatarDataUrl';
import { fileToAvatarDataUrl } from '@/features/onboarding/lib/fileToAvatarDataUrl';
import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui';
import styles from './AvatarPicker.module.css';

interface AvatarPickerProps {
    value: string | null;
    firstName: string;
    lastName: string;
    gradient: AvatarGradient;
    onChange: (dataUrl: string | null) => void;
    disabled?: boolean;
}

export const AvatarPicker = ({
    value,
    firstName,
    lastName,
    gradient,
    onChange,
    disabled = false,
}: AvatarPickerProps) => {
    const { t } = useTranslation();
    const inputRef = useRef<HTMLInputElement>(null);
    const initials = getAvatarInitials(firstName, lastName);

    const handleFileChange = async (file: File | undefined) => {
        if (!file) {
            return;
        }

        try {
            const dataUrl = await fileToAvatarDataUrl(file);
            onChange(dataUrl);
        } catch {
            // ignore invalid/unsupported images
        }
    };

    const handleClear = (event: MouseEvent<HTMLButtonElement>) => {
        event.preventDefault();
        event.stopPropagation();
        onChange(null);
    };

    const letterAvatarStyle = {
        '--avatar-from': gradient.from,
        '--avatar-to': gradient.to,
    } as CSSProperties;

    return (
        <div className={styles.root}>
            <div className={styles.picker}>
                <Button
                    type="button"
                    variant="secondary"
                    className={styles.trigger}
                    disabled={disabled}
                    aria-label={t('onboarding.chooseAvatar')}
                    onClick={() => inputRef.current?.click()}
                >
                    {value ? (
                        <Image
                            src={value}
                            alt=""
                            width={96}
                            height={96}
                            unoptimized
                            className={styles.image}
                        />
                    ) : initials ? (
                        <span
                            className={[
                                styles.letterAvatar,
                                initials.length > 1 ? styles.letterAvatarWide : '',
                            ]
                                .filter(Boolean)
                                .join(' ')}
                            style={letterAvatarStyle}
                            aria-hidden
                        >
                            {initials}
                        </span>
                    ) : (
                        <span className={styles.placeholder} aria-hidden>
                            +
                        </span>
                    )}
                </Button>
                {value ? (
                    <button
                        type="button"
                        className={styles.clear}
                        disabled={disabled}
                        aria-label={t('onboarding.removeAvatar')}
                        onClick={handleClear}
                    >
                        ×
                    </button>
                ) : null}
            </div>
            <input
                ref={inputRef}
                className={styles.input}
                type="file"
                accept="image/*"
                disabled={disabled}
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    void handleFileChange(file);
                }}
            />
        </div>
    );
};
