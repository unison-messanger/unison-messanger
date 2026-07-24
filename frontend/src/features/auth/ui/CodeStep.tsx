'use client';

import { useEffect, useRef } from 'react';
import { getCountryDialCode } from '@/entities/country';
import { AUTH_CODE_LENGTH } from '@/features/auth/model/types';
import { useTranslation } from '@/shared/i18n';
import { formatPhoneNumber } from '@/shared/lib/phone';
import { Button, Form, OtpInput, type OtpInputHandle } from '@/shared/ui';
import sharedStyles from './authSteps.module.css';
import styles from './CodeStep.module.css';

const SLIDE_DURATION_MS = 350;

interface CodeStepProps {
    countryCode: string;
    phone: string;
    code: string;
    isActive: boolean;
    isSubmitting?: boolean;
    error?: string | null;
    onCodeChange: (value: string) => void;
    onBack: () => void;
    onSubmit: (code: string) => void;
}

export const CodeStep = ({
    countryCode,
    phone,
    code,
    isActive,
    isSubmitting = false,
    error = null,
    onCodeChange,
    onBack,
    onSubmit,
}: CodeStepProps) => {
    const { t } = useTranslation();
    const otpRef = useRef<OtpInputHandle>(null);
    const dialCode = getCountryDialCode(countryCode);
    const formattedPhone = formatPhoneNumber(countryCode, dialCode, phone);

    useEffect(() => {
        if (!isActive || isSubmitting) {
            return;
        }

        const timerId = window.setTimeout(() => {
            otpRef.current?.focus({ preventScroll: true });
        }, SLIDE_DURATION_MS);

        return () => window.clearTimeout(timerId);
    }, [isActive, isSubmitting]);

    const handleSubmit = () => {
        if (code.length !== AUTH_CODE_LENGTH || isSubmitting) {
            return;
        }

        onSubmit(code);
    };

    return (
        <div className={styles.root}>
            <p className={styles.phoneHint}>{formattedPhone}</p>
            <Form className={sharedStyles.fields} onSubmit={handleSubmit} showSubmit={false}>
                <OtpInput
                    ref={otpRef}
                    id="code"
                    name="code"
                    label={t('auth.verificationCode')}
                    length={AUTH_CODE_LENGTH}
                    value={code}
                    disabled={isSubmitting}
                    onChange={onCodeChange}
                    onComplete={onSubmit}
                />
                {error ? <p className={sharedStyles.error}>{error}</p> : null}
            </Form>
            <Button
                type="button"
                variant="link"
                className={styles.backLink}
                disabled={isSubmitting}
                onClick={onBack}
            >
                {t('auth.editPhone')}
            </Button>
        </div>
    );
};
