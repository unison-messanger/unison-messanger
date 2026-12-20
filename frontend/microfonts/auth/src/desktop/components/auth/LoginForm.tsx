import { useEffect, useRef, useState, type FC } from 'react';
import { useNavigate } from 'react-router';
import type { AuthLayoutMessages } from '../../../../../../contracts/auth';
import { getCountryDialCode } from '../../../entities/country';
import { clearAuthSession } from '../../../features/auth/model/authSession';
import { getAuthErrorMessageKey } from '../../../features/auth/model/getAuthErrorMessageKey';
import { SecondFactorForm } from '../../../features/auth/model/SecondFactorForm';
import { useAuthFlow } from '../../../features/auth/model/useAuthFlow';
import { useAuthStepLayout } from '../../../features/auth/model/useAuthStepLayout';
import { clearAccessToken, setAccessToken } from '../../../session/accessToken';
import { useAuthRuntime } from '../../../runtime';
import {
    AuthLoading,
    BrandHeader,
    Button,
    DesktopAuthPageContent,
    DesktopLoginFormView,
    Text,
    UnisonLogo,
} from '@unison-messanger/ui-kit';
import { toE164Phone } from '@unison-messanger/ui-kit/phone';
import { CodeStep } from './CodeStep';
import { PhoneStep } from './PhoneStep';

interface LoginFormProps {
    withPageContent?: boolean;
}

export const LoginForm: FC<LoginFormProps> = ({ withPageContent = false }) => {
    const { client, translations, locale, resolveAuthenticatedLandingPath } = useAuthRuntime();
    const navigate = useNavigate();
    const {
        isReady,
        step,
        countryCode,
        phone,
        code,
        resendAvailableAt,
        setCode,
        setCountryCode,
        setPhone,
        goToCodeStep,
        goToPhoneStep,
        markOtpSent,
    } = useAuthFlow();
    const { layout, isLoading, isUnavailable, phoneLayout, otpLayout } = useAuthStepLayout(step);
    const loadingLabel = translations?.messages['auth.loading'];
    const pageLayout = isLoading ? phoneLayout ?? otpLayout : layout;
    const pageTitle = withPageContent ? pageLayout?.pageTitle : undefined;
    const [shouldAnimate, setShouldAnimate] = useState(false);
    const [isSendingOtp, setIsSendingOtp] = useState(false);
    const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
    const [phoneError, setPhoneError] = useState<keyof AuthLayoutMessages | null>(null);
    const [codeError, setCodeError] = useState<keyof AuthLayoutMessages | null>(null);
    const [challenge, setChallenge] = useState<string | null>(null);
    const isVerifyingRef = useRef(false);

    useEffect(() => {
        const frameId = requestAnimationFrame(() => {
            setShouldAnimate(true);
        });

        return () => cancelAnimationFrame(frameId);
    }, []);

    useEffect(() => {
        if (pageTitle) {
            document.title = pageTitle;
        }
    }, [pageTitle]);

    if (isReady && isUnavailable) {
        return (
            <Button variant="secondary" onClick={() => window.location.reload()}>
                <Text>{locale.startsWith('ru') ? 'Попробовать ещё раз' : 'Try again'}</Text>
            </Button>
        );
    }

    if (!isReady || !pageLayout) {
        return <AuthLoading label={loadingLabel} />;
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
            await client.sendOtp({
                region: countryCode,
                phone: getE164Phone(),
            });
            goToCodeStep(countryCode, phone);
        } catch (error) {
            setPhoneError(getAuthErrorMessageKey(error, 'sendCodeError'));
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
            const result = await client.verifyOtp(challenge
                ? { challenge, secondFactorCode: nextCode }
                : { phone: getE164Phone(), code: nextCode });
            if (result.secondFactorChallenge) {
                setChallenge(result.secondFactorChallenge);
                setCode('');
                return;
            }
            if (!result.accessToken) throw new Error('Missing access token');
            setAccessToken(result.accessToken);

            const landingPath = await resolveAuthenticatedLandingPath();

            if (landingPath === '/login') {
                clearAccessToken();
                setCodeError('verifyError');
                setCode('');
                return;
            }

            clearAuthSession();
            navigate(landingPath, { replace: true });
        } catch (error) {
            setCodeError(getAuthErrorMessageKey(error, 'verifyError'));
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
            await client.sendOtp({
                region: countryCode,
                phone: getE164Phone(),
            });
            markOtpSent();
        } catch (error) {
            setCodeError(getAuthErrorMessageKey(error, 'sendCodeError'));
        } finally {
            setIsSendingOtp(false);
        }
    };

    const handleBackToPhone = () => {
        setCodeError(null);
        goToPhoneStep();
    };

    const loadingStep = <Text as="p" role="status">{loadingLabel}</Text>;
    const form = (
        <DesktopLoginFormView
            step={step}
            shouldAnimate={shouldAnimate}
            phoneHint={phoneLayout?.phone.hint ?? ''}
            codeHint={challenge ? '' : otpLayout?.code.hint ?? ''}
            phoneStep={phoneLayout ? (
                <PhoneStep
                    layout={phoneLayout}
                    countryCode={countryCode}
                    phone={phone}
                    isSubmitting={isSendingOtp}
                    error={phoneError ? phoneLayout.messages[phoneError] : null}
                    onCountryCodeChange={setCountryCode}
                    onPhoneChange={setPhone}
                    onSubmit={handlePhoneSubmit}
                />
            ) : step === 1 ? loadingStep : null}
            codeStep={challenge ? (
                <SecondFactorForm
                    locale={locale}
                    pending={isVerifyingOtp}
                    error={codeError && otpLayout ? otpLayout.messages[codeError] : null}
                    onSubmit={handleCodeSubmit}
                    onBack={() => { setChallenge(null); setCodeError(null); }}
                />
            ) : otpLayout ? (
                <CodeStep
                    layout={otpLayout.code}
                    countryCode={countryCode}
                    phone={phone}
                    code={code}
                    resendAvailableAt={resendAvailableAt}
                    isActive={step === 2}
                    isSubmitting={isVerifyingOtp}
                    isResending={isSendingOtp}
                    error={codeError ? otpLayout.messages[codeError] : null}
                    onCodeChange={setCode}
                    onBack={handleBackToPhone}
                    onResend={handleResendOtp}
                    onSubmit={handleCodeSubmit}
                />
            ) : step === 2 ? loadingStep : null}
        />
    );

    if (!withPageContent) {
        return form;
    }

    const { brand } = pageLayout;

    return (
        <DesktopAuthPageContent
            brand={(
                <BrandHeader
                    title={brand.title}
                    logo={<UnisonLogo title={brand.alt} image={brand.image} size={72} />}
                />
            )}
        >
            {form}
        </DesktopAuthPageContent>
    );
};
