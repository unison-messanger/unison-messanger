import { type FC, type ReactNode } from 'react';
import { Button } from '../../../common/Button/src';
import { Form } from '../../../common/Form/src';
import { TelephoneInput, type TelephoneInputProps } from '../../../common/TelephoneInput/src';
import { Text } from '../../../common/Text/src';
import styles from './PhoneStep.module.css';

export interface DesktopPhoneStepProps {
    countrySelect: ReactNode;
    countryCode: string;
    dialCode: string;
    phone: string;
    phoneLabel: string;
    phoneName?: string;
    phonePlaceholder?: string;
    submitLabel: string;
    isComplete: boolean;
    isSubmitting?: boolean;
    error?: string | null;
    onPhoneChange: TelephoneInputProps['onChange'];
    onSubmit: () => void;
}

export const DesktopPhoneStep: FC<DesktopPhoneStepProps> = ({
    countrySelect, countryCode, dialCode, phone, phoneLabel, phoneName = 'phone', phonePlaceholder, submitLabel,
    isComplete, isSubmitting = false, error, onPhoneChange, onSubmit,
}) => (
    <Form className={styles.fields} onSubmit={() => {
        if (isComplete && !isSubmitting) { onSubmit(); }
    }}>
        {countrySelect}
        <TelephoneInput
            label={phoneLabel}
            name={phoneName}
            placeholder={phonePlaceholder}
            id="phone"
            countryCode={countryCode}
            dialCode={dialCode}
            value={phone}
            onChange={onPhoneChange}
        />
        {error ? <Text as="p" className={styles.error}>{error}</Text> : null}
        {isComplete ? (
            <Button type="submit" variant="primary" fullWidth disabled={isSubmitting}>
                <Text>{submitLabel}</Text>
            </Button>
        ) : null}
    </Form>
);
