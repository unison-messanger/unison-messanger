'use client';

import { useEffect, useState } from 'react';
import type { UserProfile } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { Avatar, Button, Close } from '@/shared/ui';

import styles from './MessengerLayout.module.css';

const EXIT_MS = 320;

interface ProfilePaneProps {
    profile: UserProfile;
    open: boolean;
    onClose: () => void;
}

export function ProfilePane({ profile, open, onClose }: ProfilePaneProps) {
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
            className={[styles.profilePane, entered ? styles.profilePaneEntered : '']
                .filter(Boolean)
                .join(' ')}
            aria-label={t('messenger.profile')}
            aria-hidden={!entered}
        >
            <div className={styles.profilePaneInner}>
                <header className={styles.profileHeader}>
                    <Button
                        type="button"
                        variant="ghost"
                        className={styles.menuButton}
                        onClick={onClose}
                        aria-label={t('messenger.closeProfile')}
                    >
                        <Close />
                    </Button>
                    <h2 className={styles.profileTitle}>{t('messenger.profile')}</h2>
                </header>
                <div className={styles.profileBody}>
                    <Avatar
                        src={profile.avatar}
                        alt={profile.displayName}
                        name={profile.displayName}
                        size={96}
                    />
                    <p className={styles.profileName}>{profile.displayName}</p>
                    {profile.username ? (
                        <p className={styles.profileUsername}>@{profile.username}</p>
                    ) : null}
                    {profile.bio ? <p className={styles.profileBio}>{profile.bio}</p> : null}
                </div>
            </div>
        </section>
    );
}
