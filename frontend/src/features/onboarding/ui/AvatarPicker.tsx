'use client';

import Image from 'next/image';
import { useRef } from 'react';
import { fileToAvatarDataUrl } from '@/features/onboarding/lib/fileToAvatarDataUrl';
import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui';
import styles from './AvatarPicker.module.css';

interface AvatarPickerProps {
    value: string | null;
    onChange: (dataUrl: string) => void;
    disabled?: boolean;
}

export const AvatarPicker = ({ value, onChange, disabled = false }: AvatarPickerProps) => {
    const { t } = useTranslation();
    const inputRef = useRef<HTMLInputElement>(null);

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

    return (
        <div className={styles.root}>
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
                ) : (
                    <span className={styles.placeholder} aria-hidden>
                        +
                    </span>
                )}
            </Button>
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
