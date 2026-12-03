import { useId, useState, type FC } from 'react';
import { useNavigate } from 'react-router';
import { createGroupChat, notifyChatsChanged } from '@/entities/chat';
import type { UserProfile } from '@/entities/user';
import { useTranslation } from '@/shared/i18n';
import { Button, ChatDialog, ChatDialogRow, ChatDialogSection, Field, Text } from '@unison-messanger/ui-kit';
import { ChatUserFinder } from './ChatUserFinder';

interface CreateGroupDialogProps {
    viewerId: string;
    onClose: () => void;
}

export const CreateGroupDialog: FC<CreateGroupDialogProps> = ({ viewerId, onClose }) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const nameId = useId();
    const [name, setName] = useState('');
    const [members, setMembers] = useState<UserProfile[]>([]);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);

    const create = async () => {
        if (saving || !name.trim() || members.length === 0) return;
        setSaving(true);
        setFailed(false);
        try {
            const roomId = await createGroupChat(name.trim(), members.map(({ id }) => id));
            notifyChatsChanged();
            onClose();
            void navigate(`/chats/${encodeURIComponent(roomId)}`);
        } catch {
            setSaving(false);
            setFailed(true);
        }
    };

    return (
        <ChatDialog title={t('messenger.createGroup')} closeLabel={t('common.close')} onClose={() => { if (!saving) onClose(); }}>
            <Field id={nameId} name="group-name" label={t('messenger.groupName')}
                value={name} onChange={setName} maxLength={100} autoFocus />
            <ChatDialogSection title={t('messenger.groupMembers')}>
                {members.map((user) => (
                    <ChatDialogRow key={user.id} title={user.displayName || user.username || user.id}>
                        <Button variant="ghost" disabled={saving}
                            onClick={() => setMembers((current) => current.filter((item) => item.id !== user.id))}>
                            <Text>{t('messenger.removeMember')}</Text>
                        </Button>
                    </ChatDialogRow>
                ))}
                <ChatUserFinder exclude={[viewerId, ...members.map(({ id }) => id)]}
                    disabled={saving || members.length >= 255}
                    onAdd={(user) => setMembers((current) => current.some(({ id }) => id === user.id) ? current : [...current, user])} />
            </ChatDialogSection>
            {failed ? <Text role="alert">{t('messenger.createGroupFailed')}</Text> : null}
            <Button disabled={!name.trim() || members.length === 0 || saving} onClick={() => { void create(); }}>
                <Text>{t(saving ? 'common.loading' : 'messenger.createGroup')}</Text>
            </Button>
        </ChatDialog>
    );
};
