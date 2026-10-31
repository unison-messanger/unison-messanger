import styles from './TypingIndicator.module.css';
import { type FC } from 'react';
import { Text } from '../../Text/src';

export interface TypingIndicatorProps {
    label?: string;
    fontSize?: number;
}

export const TypingIndicator: FC<TypingIndicatorProps> = ({ label = 'Typing', fontSize }) => {
    return (
        <span
            className={[styles.presence, styles.presenceTyping].join(' ')}
            style={{ fontSize }}
            aria-live="polite"
        >
            <Text rows={1} className={styles.label}>{label}</Text>
            <span className={styles.typingDots} aria-hidden>
                <span className={styles.typingDot} />
                <span className={styles.typingDot} />
                <span className={styles.typingDot} />
            </span>
        </span>
    );
};
