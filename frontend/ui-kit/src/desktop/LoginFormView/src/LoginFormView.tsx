import { type FC, type ReactNode } from 'react';
import { Text } from '../../../common/Text/src';
import styles from './LoginFormView.module.css';

export interface DesktopLoginFormViewProps {
    step: number;
    shouldAnimate?: boolean;
    phoneHint: string;
    codeHint: string;
    phoneStep: ReactNode;
    codeStep: ReactNode;
}

export const DesktopLoginFormView: FC<DesktopLoginFormViewProps> = ({
    step, shouldAnimate = false, phoneHint, codeHint, phoneStep, codeStep,
}) => {
    const trackClassName = [
        styles.track,
        step === 2 ? styles.trackStep2 : '',
        shouldAnimate ? styles.trackAnimated : '',
    ].filter(Boolean).join(' ');

    return (
        <div className={styles.form}>
            <div className={styles.viewport}>
                <div className={trackClassName}>
                    <div className={styles.slide} aria-hidden={step !== 1} inert={step !== 1 ? true : undefined}>
                        <Text as="p" className={styles.subtitle}>{phoneHint}</Text>
                        {phoneStep}
                    </div>
                    <div className={styles.slide} aria-hidden={step !== 2} inert={step !== 2 ? true : undefined}>
                        <Text as="p" className={styles.subtitle}>{codeHint}</Text>
                        {codeStep}
                    </div>
                </div>
            </div>
        </div>
    );
};
