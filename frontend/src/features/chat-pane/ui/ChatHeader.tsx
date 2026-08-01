'use client';

import Link from 'next/link';
import { useTranslation } from '@/shared/i18n';
import { Avatar } from '@/shared/ui';
import { formatPresenceLabel } from '../lib/formatPresenceLabel';
import type { PeerPresence } from '../model/types';
import styles from './ChatPane.module.css';
export type { PeerPresence };

interface ChatHeaderProps {
    title: string;
    avatarUrl: string | null;
    presence: PeerPresence | null;
}

function TypingIndicator() {
    const { t } = useTranslation();

    return (
        <span className={[styles.presence, styles.presenceTyping].join(' ')} aria-live="polite">
            {t('messenger.typing')}
            <span className={styles.typingDots} aria-hidden>
                <span className={styles.typingDot} />
                <span className={styles.typingDot} />
                <span className={styles.typingDot} />
            </span>
        </span>
    );
}

export function ChatHeader({ title, avatarUrl, presence }: ChatHeaderProps) {
    const { t } = useTranslation();
    const isTyping = Boolean(presence?.isTyping);
    const presenceLabel = isTyping ? null : formatPresenceLabel(presence, t);

    return (
        <header className={styles.header}>
            <Link href="/" className={styles.backLink} aria-label={t('messenger.backToChats')}>
                ←
            </Link>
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
