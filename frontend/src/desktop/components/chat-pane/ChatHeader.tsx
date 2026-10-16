import { formatPresenceLabel } from '@/entities/chat-pane/lib/formatPresenceLabel';
import type { PeerPresence } from '@/entities/chat-pane/model/types';
import { useTranslation } from '@/shared/i18n';
import { Avatar } from '@/shared/ui';
import styles from './ChatPane.module.css';
import { type FC } from 'react';
export type { PeerPresence };

interface ChatHeaderProps {
    title: string;
    avatarUrl: string | null;
    presence: PeerPresence | null;
}

const TypingIndicator: FC = () => {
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
}

export const ChatHeader: FC<ChatHeaderProps> = ({ title, avatarUrl, presence }) => {
    const { t } = useTranslation();
    const isTyping = Boolean(presence?.isTyping);
    const presenceLabel = isTyping ? null : formatPresenceLabel(presence, t);

    return (
        <header className={styles.header}>
            <Avatar src={avatarUrl} name={title} size={40} />
            <div className={styles.headerMeta}>
                <h2 className={styles.headerTitle}>{title}</h2>
                {isTyping ? (
                    <TypingIndicator />
                ) : (
                    presenceLabel && (
                        <span
                            className={[
                                styles.presence,
                                presence?.online ? styles.presenceOnline : '',
                            ]
                                .filter(Boolean)
                                .join(' ')}
                        >
                            {presenceLabel}
                        </span>
                    )
                )}
            </div>
        </header>
    );
}
