import { useEffect, useState, type FC } from 'react';
import type { UserProfile } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { Avatar, Button, Cross } from '@/shared/ui';
import styles from './ProfilePane.module.css';

const EXIT_MS = 320;

interface ProfilePaneProps {
    profile: UserProfile;
    open: boolean;
    onClose: () => void;
}

export const ProfilePane: FC<ProfilePaneProps> = ({ profile, open, onClose }) => {
    const { t } = useTranslation();
    const [rendered, setRendered] = useState(open);
    const [entered, setEntered] = useState(open);

    if (open && !rendered) {
        setRendered(true);
    }

    useEffect(() => {
        if (!open) {
            setEntered(false);
            return;
        }

        const frame = requestAnimationFrame(() => {
            setEntered(true);
        });

        return () => cancelAnimationFrame(frame);
    }, [open]);

    useEffect(() => {
        if (open) {
            return;
        }

        const timeout = window.setTimeout(() => {
            setRendered(false);
        }, EXIT_MS);

        return () => window.clearTimeout(timeout);
    }, [open]);

    if (!rendered) {
        return null;
    }

    return (
        <section
            className={[
                styles.pane,
                styles.overlay,
                entered ? styles.overlayEntered : '',
            ]
                .filter(Boolean)
                .join(' ')}
            aria-label={t('messenger.profile')}
            aria-hidden={!entered}
        >
            <div
                className={[styles.inner, styles.overlayInner].join(' ')}
            >
                <header className={styles.header}>
                    <Button
                        type="button"
                        variant="ghost"
                        className={styles.menuButton}
                        onClick={onClose}
                        aria-label={t('messenger.closeProfile')}
                    >
                        <Cross />
                    </Button>
                    <h2 className={styles.title}>{t('messenger.profile')}</h2>
                </header>
                <div className={styles.body}>
                    <Avatar
                        src={profile.avatar}
                        alt={profile.displayName}
                        name={profile.displayName}
                        size={96}
                    />
                    <p className={styles.name}>{profile.displayName}</p>
                    {profile.username ? (
                        <p className={styles.username}>@{profile.username}</p>
                    ) : null}
                    {profile.bio ? <p className={styles.bio}>{profile.bio}</p> : null}
                </div>
            </div>
        </section>
    );
}
