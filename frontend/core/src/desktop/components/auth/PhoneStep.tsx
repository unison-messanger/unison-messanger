import {
    CountrySelect,
    detectCountryFromPhoneInput,
    getCountryDialCode,
} from '@/entities/country';
import { useAutoDetectCountry } from '@/features/auth/model/useAutoDetectCountry';
import { useTranslation } from '@/shared/i18n';
import { isPhoneNumberComplete } from '@/shared/lib/phone';
import { Form, TelephoneInput, Button } from '@/shared/ui';
import styles from './authSteps.module.css';
import { type FC } from 'react';

interface PhoneStepProps {
    countryCode: string;
    phone: string;
    isSubmitting?: boolean;
    error?: string | null;
    onCountryCodeChange: (value: string | ((current: string) => string)) => void;
    onPhoneChange: (value: string) => void;
    onSubmit: () => void;
}

export const PhoneStep: FC<PhoneStepProps> = ({
    countryCode,
    phone,
    isSubmitting = false,
    error = null,
    onCountryCodeChange,
    onPhoneChange,
    onSubmit,
}) => {
    const { t } = useTranslation();

    useAutoDetectCountry(onCountryCodeChange);

    const dialCode = getCountryDialCode(countryCode);
    const isFormComplete = isPhoneNumberComplete(countryCode, dialCode, phone);

    const handleCountryChange = (nextCountryCode: string) => {
        onCountryCodeChange(nextCountryCode);
        onPhoneChange('');
    };

    const handlePhoneChange = (
        nationalDigits: string,
        rawValue: string,
        clearCountry = false,
    ) => {
        if (clearCountry) {
            onCountryCodeChange('');

            const detectedCountry = detectCountryFromPhoneInput(rawValue);

            if (detectedCountry) {
                onCountryCodeChange(detectedCountry.countryCode);
                onPhoneChange(detectedCountry.nationalDigits);
                return;
            }

            onPhoneChange(nationalDigits);
            return;
        }

        if (!countryCode) {
            const detectedCountry = detectCountryFromPhoneInput(rawValue);

            if (detectedCountry) {
                onCountryCodeChange(detectedCountry.countryCode);
                onPhoneChange(detectedCountry.nationalDigits);
                return;
            }

            if (rawValue.trim().startsWith('+')) {
                onPhoneChange('');
                return;
            }

            onPhoneChange(nationalDigits);
            return;
        }

        onPhoneChange(nationalDigits);
    };

    const handleSubmit = () => {
        if (!isFormComplete || isSubmitting) {
            return;
        }

        onSubmit();
    };

    return (
        <Form className={styles.fields} onSubmit={handleSubmit}>
            <CountrySelect value={countryCode} onChange={handleCountryChange} />
            <TelephoneInput
                label={t('auth.phone')}
                name="phone"
                id="phone"
                countryCode={countryCode}
                dialCode={dialCode}
                value={phone}
                onChange={handlePhoneChange}
            />
            {error ? <p className={styles.error}>{error}</p> : null}
            {isFormComplete ? (
                <Button type="submit" variant="primary" fullWidth disabled={isSubmitting}>
                    {t('auth.nextStep')}
                </Button>
            ) : null}
        </Form>
    );
};
