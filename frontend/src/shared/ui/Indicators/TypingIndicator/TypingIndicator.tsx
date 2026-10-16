import { useTranslation } from '../../../i18n';
import styles from '../presence.module.css';
import { type FC } from 'react';

export const TypingIndicator: FC = () => {
    const { t } = useTranslation();

    return (
        <span
            className={[styles.presence, styles.presenceTyping].join(' ')}
            aria-live="polite"
        >
            {t('messenger.typing')}
            <span className={styles.typingDots} aria-hidden>
                <span className={styles.typingDot} />
                <span className={styles.typingDot} />
                <span className={styles.typingDot} />
            </span>
        </span>
    );
};
