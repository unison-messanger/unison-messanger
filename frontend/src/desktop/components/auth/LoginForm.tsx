import { useEffect, useRef, useState, type FC } from 'react';
import { useNavigate } from 'react-router';
import { getCountryDialCode } from '@/entities/country';
import { resolveAuthenticatedLandingPath } from '@/entities/user';
import { sendOtp, verifyOtp } from '@/features/auth/api';
import { clearAuthSession } from '@/features/auth/model/authSession';
import { getAuthErrorMessageKey } from '@/features/auth/model/getAuthErrorMessageKey';
import { useAuthFlow } from '@/features/auth/model/useAuthFlow';
import { clearAccessToken, setAccessToken } from '@/shared/auth';
import { useTranslation } from '@/shared/i18n';
import { AuthLoading } from '@/shared/ui';
import { toE164Phone } from '@/shared/lib/phone';
import { CodeStep } from './CodeStep';
import { PhoneStep } from './PhoneStep';
import styles from './LoginForm.module.css';

export const LoginForm: FC = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const {
        isReady,
        step,
        countryCode,
        phone,
        code,
        setCode,
        setCountryCode,
        setPhone,
        goToCodeStep,
        goToPhoneStep,
    } = useAuthFlow();
    const [shouldAnimate, setShouldAnimate] = useState(false);
    const [isSendingOtp, setIsSendingOtp] = useState(false);
    const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
    const [phoneError, setPhoneError] = useState<string | null>(null);
    const [codeError, setCodeError] = useState<string | null>(null);
    const isVerifyingRef = useRef(false);

    useEffect(() => {
        const frameId = requestAnimationFrame(() => {
            setShouldAnimate(true);
        });

        return () => cancelAnimationFrame(frameId);
    }, []);

    if (!isReady) {
        return <AuthLoading />;
    }

    const getE164Phone = () => {
        const dialCode = getCountryDialCode(countryCode);
        return toE164Phone(dialCode, phone);
    };

    const handlePhoneSubmit = async () => {
        if (isSendingOtp) {
            return;
        }

        setIsSendingOtp(true);
        setPhoneError(null);

        try {
            await sendOtp({
                region: countryCode,
                phone: getE164Phone(),
            });
            goToCodeStep();
        } catch (error) {
            setPhoneError(t(getAuthErrorMessageKey(error, 'auth.sendCodeError')));
        } finally {
            setIsSendingOtp(false);
        }
    };

    const handleCodeSubmit = async (nextCode: string) => {
        if (isVerifyingRef.current) {
            return;
        }

        isVerifyingRef.current = true;
        setIsVerifyingOtp(true);
        setCodeError(null);

        try {
            const { accessToken } = await verifyOtp({
                phone: getE164Phone(),
                code: nextCode,
            });

            setAccessToken(accessToken);

            const landingPath = await resolveAuthenticatedLandingPath();

            if (landingPath === '/login') {
                clearAccessToken();
                setCodeError(t('auth.verifyError'));
                setCode('');
                return;
            }

            clearAuthSession();
            navigate(landingPath, { replace: true });
        } catch (error) {
            setCodeError(t(getAuthErrorMessageKey(error, 'auth.verifyError')));
            setCode('');
        } finally {
            isVerifyingRef.current = false;
            setIsVerifyingOtp(false);
        }
    };

    const handleResendOtp = async () => {
        if (isSendingOtp || isVerifyingOtp) {
            return;
        }

        setIsSendingOtp(true);
        setCodeError(null);

        try {
            await sendOtp({
                region: countryCode,
                phone: getE164Phone(),
            });
        } catch (error) {
            setCodeError(t(getAuthErrorMessageKey(error, 'auth.sendCodeError')));
            throw error;
        } finally {
            setIsSendingOtp(false);
        }
    };

    const handleBackToPhone = () => {
        setCodeError(null);
        goToPhoneStep();
    };

    const trackClassName = [
        styles.track,
        step === 2 ? styles.trackStep2 : '',
        shouldAnimate ? styles.trackAnimated : '',
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <div className={styles.form}>
            <div className={styles.viewport}>
                <div className={trackClassName}>
                    <div
                        className={styles.slide}
                        aria-hidden={step !== 1}
                        inert={step !== 1 ? true : undefined}
                    >
                        <p className={styles.subtitle}>{t('auth.phoneStepHint')}</p>
                        <PhoneStep
                            countryCode={countryCode}
                            phone={phone}
                            isSubmitting={isSendingOtp}
                            error={phoneError}
                            onCountryCodeChange={setCountryCode}
                            onPhoneChange={setPhone}
                            onSubmit={handlePhoneSubmit}
                        />
                    </div>
                    <div
                        className={styles.slide}
                        aria-hidden={step !== 2}
                        inert={step !== 2 ? true : undefined}
                    >
                        <p className={styles.subtitle}>{t('auth.codeStepHint')}</p>
                        <CodeStep
                            countryCode={countryCode}
                            phone={phone}
                            code={code}
                            isActive={step === 2}
                            isSubmitting={isVerifyingOtp}
                            isResending={isSendingOtp}
                            error={codeError}
                            onCodeChange={setCode}
                            onBack={handleBackToPhone}
                            onResend={handleResendOtp}
                            onSubmit={handleCodeSubmit}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
};
