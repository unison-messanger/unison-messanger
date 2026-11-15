import { type FC, type Ref } from 'react';
import { Button } from '../../../common/Button/src';
import { Form } from '../../../common/Form/src';
import { OtpInput, type OtpInputHandle } from '../../../common/OtpInput/src';
import { Text } from '../../../common/Text/src';
import styles from './CodeStep.module.css';

export interface DesktopCodeStepProps {
    formattedPhone: string;
    code: string;
    codeLength: number;
    codeLabel: string;
    codeName?: string;
    resendLabel: string;
    backLabel: string;
    disabled?: boolean;
    canResend: boolean;
    error?: string | null;
    otpRef?: Ref<OtpInputHandle>;
    onCodeChange: (value: string) => void;
    onBack: () => void;
    onResend: () => void;
    onSubmit: () => void;
    onComplete: (code: string) => void;
}

export const DesktopCodeStep: FC<DesktopCodeStepProps> = ({
    formattedPhone, code, codeLength, codeLabel, codeName = 'code', resendLabel, backLabel,
    disabled = false, canResend, error, otpRef, onCodeChange, onBack,
    onResend, onSubmit, onComplete,
}) => {
    return (
        <div className={styles.root}>
            <Text as="p" className={styles.phoneHint}>{formattedPhone}</Text>
            <Form className={styles.fields} onSubmit={onSubmit}>
                <OtpInput
                    ref={otpRef}
                    id="code"
                    name={codeName}
                    label={codeLabel}
                    length={codeLength}
                    value={code}
                    disabled={disabled}
                    onChange={onCodeChange}
                    onComplete={onComplete}
                />
                {error ? <Text as="p" className={styles.error}>{error}</Text> : null}
            </Form>
            <Button
                type="button"
                variant="link"
                className={styles.resendLink}
                disabled={!canResend}
                onClick={onResend}
            >
                <Text>{resendLabel}</Text>
            </Button>
            <Button
                type="button"
                variant="link"
                className={styles.backLink}
                disabled={disabled}
                onClick={onBack}
            >
                <Text>{backLabel}</Text>
            </Button>
        </div>
    );
};
