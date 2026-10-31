import { useEffect, useRef, useState, type FC } from 'react';
import { getCountryDialCode } from '../../../entities/country';
import { AUTH_CODE_LENGTH } from '../../../features/auth/model/types';
import { useAuthRuntime } from '../../../runtime';
import { formatPhoneNumber } from '@unison-messanger/ui-kit/phone';
import { DesktopCodeStep, type OtpInputHandle } from '@unison-messanger/ui-kit';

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

export const CodeStep: FC<CodeStepProps> = ({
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
}) => {
    const { t } = useAuthRuntime();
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
        <DesktopCodeStep
            formattedPhone={formattedPhone}
            code={code}
            codeLength={AUTH_CODE_LENGTH}
            codeLabel={t('auth.verificationCode')}
            resendLabel={resendLabel}
            backLabel={t('auth.editPhone')}
            disabled={isSubmitting || isResending}
            canResend={canResend}
            error={error}
            otpRef={otpRef}
            onCodeChange={onCodeChange}
            onBack={onBack}
            onResend={() => { void handleResend(); }}
            onSubmit={handleSubmit}
            onComplete={onSubmit}
        />
    );
};
