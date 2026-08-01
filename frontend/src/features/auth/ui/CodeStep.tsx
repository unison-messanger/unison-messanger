'use client';

import { useEffect, useRef, useState } from 'react';
import { getCountryDialCode } from '@/entities/country';
import { AUTH_CODE_LENGTH } from '@/features/auth/model/types';
import { useTranslation } from '@/shared/i18n';
import { formatPhoneNumber } from '@/shared/lib/phone';
import { Button, Form, OtpInput, type OtpInputHandle } from '@/shared/ui';
import sharedStyles from './authSteps.module.css';
import styles from './CodeStep.module.css';

const SLIDE_DURATION_MS = 350;
const RESEND_COOLDOWN_SEC = 60;

interface CodeStepProps {
    countryCode: string;
    phone: string;
    code: string;
    isActive: boolean;
    isSubmitting?: boolean;
    isResending?: boolean;
    error?: string | null;
    onCodeChange: (value: string) => void;
    onBack: () => void;
    onResend: () => Promise<void>;
    onSubmit: (code: string) => void;
}

export const CodeStep = ({
    countryCode,
    phone,
    code,
    isActive,
    isSubmitting = false,
    isResending = false,
    error = null,
    onCodeChange,
    onBack,
    onResend,
    onSubmit,
}: CodeStepProps) => {
    const { t } = useTranslation();
    const otpRef = useRef<OtpInputHandle>(null);
    const [secondsLeft, setSecondsLeft] = useState(RESEND_COOLDOWN_SEC);
    const dialCode = getCountryDialCode(countryCode);
    const formattedPhone = formatPhoneNumber(countryCode, dialCode, phone);
    const canResend = secondsLeft <= 0 && !isSubmitting && !isResending;

    useEffect(() => {
        if (!isActive) {
            return;
        }

        setSecondsLeft(RESEND_COOLDOWN_SEC);
    }, [isActive]);

    useEffect(() => {
        if (!isActive || secondsLeft <= 0) {
            return;
        }

        const timerId = window.setTimeout(() => {
            setSecondsLeft((current) => current - 1);
        }, 1000);

        return () => window.clearTimeout(timerId);
    }, [isActive, secondsLeft]);

    useEffect(() => {
        if (!isActive || isSubmitting || isResending) {
            return;
        }

        const timerId = window.setTimeout(() => {
            otpRef.current?.focus({ preventScroll: true });
        }, SLIDE_DURATION_MS);

        return () => window.clearTimeout(timerId);
    }, [isActive, isSubmitting, isResending]);

    const handleSubmit = () => {
        if (code.length !== AUTH_CODE_LENGTH || isSubmitting || isResending) {
            return;
        }

        onSubmit(code);
    };

    const handleResend = async () => {
        if (!canResend) {
            return;
        }

        try {
            await onResend();
            setSecondsLeft(RESEND_COOLDOWN_SEC);
        } catch {
            // Ошибка показывается родителем
        }
    };

    const resendLabel =
        secondsLeft > 0
            ? t('auth.resendCodeIn').replace('{seconds}', String(secondsLeft))
            : t('auth.resendCode');

    return (
        <div className={styles.root}>
            <p className={styles.phoneHint}>{formattedPhone}</p>
            <Form className={sharedStyles.fields} onSubmit={handleSubmit}>
                <OtpInput
                    ref={otpRef}
                    id="code"
                    name="code"
                    label={t('auth.verificationCode')}
                    length={AUTH_CODE_LENGTH}
                    value={code}
                    disabled={isSubmitting || isResending}
                    onChange={onCodeChange}
                    onComplete={onSubmit}
                />
                {error ? <p className={sharedStyles.error}>{error}</p> : null}
            </Form>
            <Button
                type="button"
                variant="link"
                className={styles.resendLink}
                disabled={!canResend}
                onClick={handleResend}
            >
                {resendLabel}
            </Button>
            <Button
                type="button"
                variant="link"
                className={styles.backLink}
                disabled={isSubmitting || isResending}
                onClick={onBack}
            >
                {t('auth.editPhone')}
            </Button>
        </div>
    );
};
