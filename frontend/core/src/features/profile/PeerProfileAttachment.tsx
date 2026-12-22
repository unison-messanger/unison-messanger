import { useState, type FC } from 'react';
import type { MessageAttachment as Attachment } from '@/entities/message';
import { useAuthenticatedMediaUrl } from '@/entities/chat-pane/lib/useAuthenticatedMediaUrl';
import { formatBytes } from '@/entities/chat-pane/lib/formatBytes';
import { downloadAttachmentFile } from '@/entities/message/api/fetchAttachment';
import { useTranslation } from '@/shared/i18n';
import { Button, ChatDialog, MessageAttachment, ProfileMediaItem, Text } from '@unison-messanger/ui-kit';
import { peerProfileLabels } from './peerProfileLabels';

interface PeerProfileAttachmentProps {
    chatId: string;
    attachment: Attachment;
    createdAt: string;
}

export const PeerProfileAttachment: FC<PeerProfileAttachmentProps> = ({ chatId, attachment, createdAt }) => {
    const { t, locale } = useTranslation();
    const labels = peerProfileLabels(t, locale);
    const [open, setOpen] = useState(false);
    const [failed, setFailed] = useState(false);
    const [pending, setPending] = useState(false);
    const isMedia = attachment.kind === 'image' || attachment.kind === 'video';
    const src = useAuthenticatedMediaUrl(chatId, isMedia ? attachment.id : undefined, attachment.encryption, attachment.mimeType);
    const fileName = attachment.fileName || t('messenger.attachFile');
    const detail = `${formatBytes(attachment.sizeBytes)} · ${new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(createdAt))}`;
    const seconds = Math.floor((attachment.durationMs ?? 0) / 1000);
    const badge = attachment.durationMs ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : undefined;
    const download = async () => {
        if (pending) return;
        setPending(true); setFailed(false);
        try { await downloadAttachmentFile(chatId, attachment.id, fileName, attachment.encryption); }
        catch { setFailed(true); }
        finally { setPending(false); }
    };
    if (attachment.kind !== 'image' && attachment.kind !== 'video' && attachment.kind !== 'file') return null;
    return <>
        <ProfileMediaItem kind={attachment.kind} src={src} fileName={fileName} mimeType={attachment.mimeType}
            detail={detail} badge={badge} onOpen={() => { setOpen(true); setFailed(false); }} />
        {open ? <ChatDialog title={fileName} closeLabel={t('common.close')} onClose={() => setOpen(false)}>
            {isMedia && src ? <MessageAttachment kind={attachment.kind} src={src} fileName={fileName} /> : null}
            <Text>{detail}</Text>
            <Button disabled={pending} onClick={() => { void download(); }}><Text>{labels('download')}</Text></Button>
            {failed ? <Text role="alert">{labels('attachmentFailed')}</Text> : null}
        </ChatDialog> : null}
    </>;
};
