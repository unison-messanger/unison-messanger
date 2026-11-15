import { useEffect, useRef, type FC } from 'react';
import type { AuthOtpStepLayout } from '../../../../../../contracts/auth';
import { getCountryDialCode } from '../../../entities/country';
import { AUTH_CODE_LENGTH } from '../../../features/auth/model/types';
import { useOtpResendCountdown } from '../../../features/auth/model/useOtpResendCountdown';
import { formatPhoneNumber } from '@unison-messanger/ui-kit/phone';
import { DesktopCodeStep, type OtpInputHandle } from '@unison-messanger/ui-kit';

const SLIDE_DURATION_MS = 350;

interface CodeStepProps {
    layout: AuthOtpStepLayout['code'];
    countryCode: string;
    phone: string;
    code: string;
    resendAvailableAt?: number;
    isActive: boolean;
    isSubmitting?: boolean;
    isResending?: boolean;
    error?: string | null;
    onCodeChange: (value: string) => void;
    onBack: () => void;
    onResend: () => void;
    onSubmit: (code: string) => void;
}

export const CodeStep: FC<CodeStepProps> = ({
    layout,
    countryCode,
    phone,
    code,
    resendAvailableAt,
    isActive,
    isSubmitting = false,
    isResending = false,
    error = null,
    onCodeChange,
    onBack,
    onResend,
    onSubmit,
}) => {
    const otpRef = useRef<OtpInputHandle>(null);
    const secondsLeft = useOtpResendCountdown(isActive ? resendAvailableAt : undefined);
    const dialCode = getCountryDialCode(countryCode);
    const formattedPhone = formatPhoneNumber(countryCode, dialCode, phone);
    const canResend = secondsLeft <= 0 && !isSubmitting && !isResending;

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

    const resendLabel =
        secondsLeft > 0
            ? layout.resend.countdownLabel.replace('{seconds}', String(secondsLeft))
            : layout.resend.label;

    return (
        <DesktopCodeStep
            formattedPhone={formattedPhone}
            code={code}
            codeLength={AUTH_CODE_LENGTH}
            codeLabel={layout.label}
            codeName={layout.key}
            resendLabel={resendLabel}
            backLabel={layout.back.label}
            disabled={isSubmitting || isResending}
            canResend={canResend}
            error={error}
            otpRef={otpRef}
            onCodeChange={onCodeChange}
            onBack={onBack}
            onResend={onResend}
            onSubmit={handleSubmit}
            onComplete={onSubmit}
        />
    );
};
