import { useState, type FC } from 'react';
import {
    formatPhoneNumber,
    formatPhonePrefix,
    parsePhoneInput,
    sanitizePhoneDraft,
} from '../../lib/phone';
import { FloatingLabel } from '../../FloatingLabel/src';
import { Input } from '../../Input/src';
import styles from '../../Field/src/Field.module.css';

export interface TelephoneInputProps {
    label: string;
    placeholder?: string;
    name: string;
    id: string;
    countryCode: string;
    dialCode: string;
    value: string;
    onChange: (value: string, rawValue: string, clearCountry?: boolean) => void;
}

export const TelephoneInput: FC<TelephoneInputProps> = ({
    label,
    placeholder,
    name,
    id,
    countryCode,
    dialCode,
    value,
    onChange,
}) => {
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
    const showCountryPrefix = Boolean(countryCode && dialCode && !value && (isFocused || !placeholder));

    const displayValue = value
        ? formatPhoneNumber(countryCode, dialCode, value)
        : showCountryPrefix
          ? formatPhonePrefix(dialCode)
          : activeDraft;

    const isFloating =
        isFocused || Boolean(placeholder) || value.length > 0 || showCountryPrefix || activeDraft.length > 0;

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
            <Input
                type="tel"
                name={name}
                id={id}
                value={displayValue}
                placeholder={placeholder}
                inputMode="tel"
                autoComplete="tel"
                aria-label={label}
                onChange={handleChange}
                onFocus={() => setIsFocused(true)}
                onBlur={handleBlur}
            />
            <FloatingLabel htmlFor={id} isFloating={isFloating}>
                {label}
            </FloatingLabel>
        </div>
    );
};
