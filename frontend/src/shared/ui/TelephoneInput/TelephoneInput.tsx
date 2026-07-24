'use client';

import { useState } from 'react';
import {
    formatPhoneNumber,
    formatPhonePrefix,
    parsePhoneInput,
    sanitizePhoneDraft,
} from '@/shared/lib/phone';
import { FloatingLabel } from '@/shared/ui/FloatingLabel';
import styles from '@/shared/ui/Input/Input.module.css';

interface TelephoneInputProps {
    label: string;
    name: string;
    id: string;
    countryCode: string;
    dialCode: string;
    value: string;
    onChange: (value: string, rawValue: string, clearCountry?: boolean) => void;
}

export const TelephoneInput = ({
    label,
    name,
    id,
    countryCode,
    dialCode,
    value,
    onChange,
}: TelephoneInputProps) => {
    const [isFocused, setIsFocused] = useState(false);
    const [draftValue, setDraftValue] = useState('');
    const [draftForCountry, setDraftForCountry] = useState(countryCode);

    if (countryCode !== draftForCountry) {
        setDraftForCountry(countryCode);

        if (countryCode || value) {
            setDraftValue('');
        }
    }

    const activeDraft = countryCode ? '' : draftValue;
    const hasSelectedCountryPrefix = Boolean(countryCode && dialCode && !value);

    const displayValue = value
        ? formatPhoneNumber(countryCode, dialCode, value)
        : hasSelectedCountryPrefix
          ? formatPhonePrefix(dialCode)
          : activeDraft;

    const isFloating =
        isFocused || value.length > 0 || hasSelectedCountryPrefix || activeDraft.length > 0;

    const handleChange = (nextValue: string) => {
        const { nationalDigits, clearCountry } = parsePhoneInput(
            dialCode,
            countryCode,
            nextValue,
        );
        const sanitizedDraft = sanitizePhoneDraft(nextValue);

        if (clearCountry) {
            setDraftValue(nationalDigits ? '' : sanitizedDraft);
            onChange(nationalDigits, nextValue, true);
            return;
        }

        if (!countryCode) {
            setDraftValue(sanitizedDraft);
            onChange(nationalDigits, nextValue, false);
            return;
        }

        setDraftValue('');
        onChange(nationalDigits, nextValue, false);
    };

    const handleBlur = () => {
        setIsFocused(false);

        if (!countryCode) {
            return;
        }

        setDraftValue('');
    };

    return (
        <div className={styles.field}>
            <input
                className={styles.input}
                type="tel"
                name={name}
                id={id}
                value={displayValue}
                inputMode="tel"
                autoComplete="tel"
                onChange={(event) => handleChange(event.target.value)}
                onFocus={() => setIsFocused(true)}
                onBlur={handleBlur}
                aria-label={label}
            />
            <FloatingLabel htmlFor={id} isFloating={isFloating}>
                {label}
            </FloatingLabel>
        </div>
    );
};
