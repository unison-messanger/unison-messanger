import { useState } from 'react';
import { useAppSelector } from '@/app/store';
import { selectUserProfile } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { profileAvatars } from './peerProfileData';
import { peerProfileLabels } from './peerProfileLabels';
import type { PeerProfileProps, ProfileDetail } from '@unison-messanger/ui-kit';

export function useOwnProfile() {
    const profile = useAppSelector(selectUserProfile);
    const { t, locale, settingsMessages } = useTranslation();
    const label = peerProfileLabels(t, locale);
    const [opened, setOpened] = useState(false);
    const [editing, setEditing] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const avatars = profileAvatars(profile);
    const copy = async (value: string) => {
        try { await navigator.clipboard.writeText(value); setNotice(label('copied')); }
        catch { setNotice(label('actionFailed')); }
    };
    const details: ProfileDetail[] = [];
    if (profile?.username) details.push({ label: label('username'), value: `@${profile.username}`,
        onCopy: () => { void copy(`@${profile.username}`); }, copyLabel: label('copyUsername') });
    if (profile) details.push({ label: label('userId'), value: profile.id,
        onCopy: () => { void copy(profile.id); }, copyLabel: label('copyId') });
    if (profile?.status) details.push({ label: label('status'), value: profile.status });
    if (profile?.bio) details.push({ label: label('bio'), value: profile.bio });
    const viewProps: PeerProfileProps = {
        displayName: profile?.displayName ?? '', avatars, details, actions: [], initiallyExpanded: false,
        labels: { title: t('messenger.profile'), close: label('close'), actions: label('actions'),
            photos: label('photos'), previousPhoto: label('previousPhoto'), nextPhoto: label('nextPhoto'),
            photoPosition: label('photoPosition'), expandPhoto: label('expandPhoto'), collapsePhoto: label('collapsePhoto'),
            loading: label('loading'), error: label('error'), retry: label('retry') },
        notice, onRetry: () => {}, onClose: () => setOpened(false),
        onEdit: () => setEditing(true), editLabel: settingsMessages.edit || (locale.startsWith('ru') ? 'Изменить' : 'Edit'),
    };
    return {
        profile, opened, editing, viewProps,
        summary: profile ? { displayName: profile.displayName, username: profile.username, avatars } : undefined,
        open: () => { setNotice(null); setOpened(true); },
        edit: () => setEditing(true),
        closeEditor: () => setEditing(false),
    };
}
