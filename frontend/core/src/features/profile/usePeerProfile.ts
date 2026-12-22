import { useEffect, useRef, useState } from 'react';
import { getUser, type UserProfile } from '@/entities/user';
import { apiRequest } from '@/shared/api';
import { copyToClipboard } from '@/entities/chat-pane/lib/copyToClipboard';
import { useTranslation } from '@/shared/i18n';
import { isSavedContact, profileAvatars } from './peerProfileData';
import { peerProfileLabels } from './peerProfileLabels';

export function usePeerProfile(userId: string, fallbackAvatar?: string | null) {
    const { t, locale } = useTranslation();
    const labels = peerProfileLabels(t, locale);
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [saved, setSaved] = useState<boolean | null>(null);
    const [contactError, setContactError] = useState(false);
    const [pending, setPending] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [revision, setRevision] = useState(0);
    const busy = useRef(false);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true); setError(false); setContactError(false);
        void getUser(userId, controller.signal).then(result => {
            if (!controller.signal.aborted) { setProfile(result); setLoading(false); }
        }).catch(() => {
            if (!controller.signal.aborted) { setError(true); setLoading(false); }
        });
        void isSavedContact(userId, controller.signal).then(result => {
            if (!controller.signal.aborted) setSaved(result);
        }).catch(() => { if (!controller.signal.aborted) setContactError(true); });
        return () => controller.abort();
    }, [userId, revision]);

    const toggleContact = async () => {
        if (busy.current || saved === null) return;
        busy.current = true; setPending(true); setNotice(null);
        try {
            await apiRequest(`/users/me/contacts/${encodeURIComponent(userId)}`, { method: saved ? 'DELETE' : 'PUT' });
            setSaved(!saved);
        } catch { setNotice(labels('actionFailed')); }
        finally { busy.current = false; setPending(false); }
    };
    const copy = async (value: string) => {
        try { await copyToClipboard(value); setNotice(labels('copied')); }
        catch { setNotice(labels('actionFailed')); }
    };

    return {
        profile, loading, error: error ? labels('error') : contactError ? labels('contactsFailed') : null,
        retry: () => setRevision(value => value + 1), saved, pending, toggleContact, copy, notice, setNotice,
        avatars: profileAvatars(profile, fallbackAvatar), labels,
    };
}
