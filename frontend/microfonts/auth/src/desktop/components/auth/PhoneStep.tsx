import {
    CountrySelect,
    detectCountryFromPhoneInput,
    getCountryDialCode,
} from '../../../entities/country';
import { useAutoDetectCountry } from '../../../features/auth/model/useAutoDetectCountry';
import { useAuthRuntime } from '../../../runtime';
import { isPhoneNumberComplete } from '@unison-messanger/ui-kit/phone';
import { DesktopPhoneStep } from '@unison-messanger/ui-kit';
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
    const { t } = useAuthRuntime();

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
        <DesktopPhoneStep
            countrySelect={<CountrySelect value={countryCode} onChange={handleCountryChange} />}
            countryCode={countryCode}
            dialCode={dialCode}
            phone={phone}
            phoneLabel={t('auth.phone')}
            submitLabel={t('auth.nextStep')}
            isComplete={isFormComplete}
            isSubmitting={isSubmitting}
            error={error}
            onPhoneChange={handlePhoneChange}
            onSubmit={handleSubmit}
        />
    );
};
