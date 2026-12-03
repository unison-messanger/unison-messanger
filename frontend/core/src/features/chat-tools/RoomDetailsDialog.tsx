import { useState, type FC } from 'react';
import { notifyChatsChanged, removeChatMember, setChatMember, setChatMessageTtl, type Chat } from '@/entities/chat';
import { approveChatDeviceChanges } from '@/entities/message/lib/chatEncryption';
import { useUserPreviews } from '@/entities/user';
import { apiRequest } from '@/shared/api';
import { useTranslation } from '@/shared/i18n';
import { Button, ChatDialog, ChatDialogChoice, ChatDialogRow, ChatDialogSection, Text } from '@unison-messanger/ui-kit';
import { ChatUserFinder } from './ChatUserFinder';

interface RoomDetailsDialogProps {
    chat: Chat;
    viewerId: string;
    onRefresh: () => Promise<unknown>;
    onRefreshHistory: () => Promise<void>;
    onClose: () => void;
}

const expiryOptions = [
    [0, 'ttlOff'],
    [60, 'ttlMinute'],
    [3600, 'ttlHour'],
    [86400, 'ttlDay'],
    [604800, 'ttlWeek'],
    [2592000, 'ttlMonth'],
] as const;

const reportReasons = ['spam', 'harassment', 'other'] as const;

export const RoomDetailsDialog: FC<RoomDetailsDialogProps> = ({ chat, viewerId, onRefresh, onRefreshHistory, onClose }) => {
    const { t } = useTranslation();
    const profiles = useUserPreviews(chat.memberIds);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState(false);
    const [reported, setReported] = useState(false);
    const [verifiedKeys, setVerifiedKeys] = useState<number | null>(null);
    const [groupReportTarget, setGroupReportTarget] = useState<string | null>(null);
    const [reportReason, setReportReason] = useState<string>(reportReasons[0]);
    const isGroup = chat.type === 'group';
    const reportTarget = isGroup ? groupReportTarget : chat.peerUserId;
    const members = chat.members ?? [];
    const viewerRole = members.find(({ userId }) => userId === viewerId)?.role;
    const canManage = viewerRole === 'owner' || viewerRole === 'admin';
    const ttl = chat.messageTtlSeconds ?? 0;
    const ttlOptions = expiryOptions.map(([value, key]) => ({ value: String(value), label: t(`messenger.${key}`) }));
    if (!ttlOptions.some(({ value }) => Number(value) === ttl)) {
        ttlOptions.push({ value: String(ttl), label: t('messenger.ttlSeconds').replace('{seconds}', String(ttl)) });
    }

    const run = async (action: () => Promise<unknown>, onSuccess?: () => void) => {
        if (pending) return;
        setPending(true);
        setError(false);
        try {
            await action();
            if (onSuccess) {
                onSuccess();
            } else {
                notifyChatsChanged();
                await onRefresh();
            }
        } catch {
            setError(true);
        } finally {
            setPending(false);
        }
    };

    const verifyKeys = () => {
        setVerifiedKeys(null);
        void run(async () => {
            const count = await approveChatDeviceChanges(chat.id, viewerId, (userId, fingerprints) => {
                const name = (profiles[userId]?.name ?? userId).replace(/[\r\n]/g, ' ');
                const title = t('messenger.verifyChatKeysFor').replace('{name}', () => name);
                return window.confirm([title, t('messenger.verifyChatKeysHint'), ...fingerprints].join('\n'));
            });
            if (count === null) return;
            await onRefreshHistory();
            notifyChatsChanged();
            setVerifiedKeys(count);
        }, () => {});
    };

    return (
        <ChatDialog title={t('messenger.chatDetails')} closeLabel={t('common.close')} onClose={onClose}>
            {chat.peerStatus ? <ChatDialogRow title={chat.title} detail={chat.peerStatus} /> : null}
            {!groupReportTarget ? <ChatDialogSection title={t('messenger.chatEncryption')}>
                <Button variant="secondary" disabled={pending} onClick={verifyKeys}>
                    <Text>{t('messenger.verifyChatKeys')}</Text>
                </Button>
                {verifiedKeys !== null ? (
                    <Text role="status">{t(verifiedKeys > 0 ? 'messenger.chatKeysVerified' : 'messenger.noChangedChatKeys')}</Text>
                ) : null}
            </ChatDialogSection> : null}
            {!groupReportTarget ? <ChatDialogSection title={t('messenger.disappearingMessages')}>
                <ChatDialogChoice label={t('messenger.disappearAfter')} options={ttlOptions} value={String(ttl)}
                    disabled={pending || (isGroup && !canManage)}
                    onChange={(value) => { void run(() => setChatMessageTtl(chat.id, Number(value))); }} />
                <Text>{t('messenger.disappearingMessagesHint')}</Text>
            </ChatDialogSection> : null}
            {isGroup && !groupReportTarget ? (
                <ChatDialogSection title={t('messenger.groupMembers')}>
                    {members.map(({ userId, role }) => {
                        const canChangeRole = viewerRole === 'owner' && role !== 'owner';
                        const canRemove = canManage && userId !== viewerId &&
                            (role === 'member' || canChangeRole);
                        const nextRole = role === 'admin' ? 'member' : 'admin';
                        return (
                            <ChatDialogRow key={userId} title={profiles[userId]?.name ?? userId}
                                detail={t(`messenger.role.${role}`)}>
                                {canChangeRole ? (
                                    <Button variant="secondary" disabled={pending}
                                        onClick={() => { void run(() => setChatMember(chat.id, userId, nextRole)); }}>
                                        <Text>{t(role === 'admin' ? 'messenger.demoteAdmin' : 'messenger.promoteAdmin')}</Text>
                                    </Button>
                                ) : null}
                                {canRemove ? (
                                    <Button variant="ghost" disabled={pending}
                                        onClick={() => { void run(() => removeChatMember(chat.id, userId)); }}>
                                        <Text>{t('messenger.removeMember')}</Text>
                                    </Button>
                                ) : null}
                                {userId !== viewerId ? (
                                    <Button variant="ghost" disabled={pending} onClick={() => {
                                        setError(false);
                                        setReported(false);
                                        setReportReason(reportReasons[0]);
                                        setGroupReportTarget(userId);
                                    }}><Text>{t('messenger.reportMember')}</Text></Button>
                                ) : null}
                            </ChatDialogRow>
                        );
                    })}
                    {canManage ? <ChatUserFinder exclude={chat.memberIds} disabled={pending}
                        onAdd={(user) => { void run(() => setChatMember(chat.id, user.id, 'member')); }} /> : null}
                </ChatDialogSection>
            ) : null}
            {reportTarget ? (
                <ChatDialogSection title={t('messenger.reportUser')}>
                    {isGroup ? <ChatDialogRow title={profiles[reportTarget]?.name ?? reportTarget} /> : null}
                    {reported ? <Text role="status">{t('messenger.reportSent')}</Text> : <>
                        <ChatDialogChoice label={t('messenger.reportReason')} options={reportReasons.map((reason) => ({
                            value: reason, label: t(`messenger.reportReason.${reason}`),
                        }))} value={reportReason} disabled={pending} onChange={setReportReason} />
                        <Button variant="secondary" disabled={pending} onClick={() => {
                            void run(() => apiRequest('/reports', {
                                method: 'POST',
                                body: { targetUserId: reportTarget, reason: reportReason },
                            }), () => setReported(true));
                        }}><Text>{t('messenger.sendReport')}</Text></Button>
                    </>}
                    {isGroup ? (
                        <Button variant="ghost" disabled={pending} onClick={() => {
                            setError(false);
                            setGroupReportTarget(null);
                        }}><Text>{t('messenger.backToMembers')}</Text></Button>
                    ) : null}
                </ChatDialogSection>
            ) : null}
            {error ? <Text role="alert">{t('messenger.chatActionFailed')}</Text> : null}
        </ChatDialog>
    );
};
