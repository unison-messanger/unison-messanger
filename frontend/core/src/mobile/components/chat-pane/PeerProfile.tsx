import { useState, type FC } from 'react';
import type { Chat } from '@/entities/chat';
import type { PeerPresence } from '@/entities/chat-pane/model/types';
import { formatPresenceLabel } from '@/entities/chat-pane/lib/formatPresenceLabel';
import { useTranslation } from '@/shared/i18n';
import { usePeerProfile } from '@/features/profile/usePeerProfile';
import { profileAttachments } from '@/features/profile/peerProfileData';
import { PeerProfileAttachment } from '@/features/profile/PeerProfileAttachment';
import { useChatHistorySearch } from '@/features/chat-tools/useChatHistorySearch';
import { RoomDetailsDialog } from '@/features/chat-tools/RoomDetailsDialog';
import { MobilePeerProfile, type ProfileOrigin, type ProfileDetail } from '@unison-messanger/ui-kit';

interface PeerProfileProps {
    chat: Chat;
    presence: PeerPresence | null;
    viewerId: string;
    origin?: ProfileOrigin;
    onClose: () => void;
    onSearch: () => void;
    onRefresh: () => Promise<unknown>;
    onRefreshHistory: () => Promise<void>;
}

export const PeerProfile: FC<PeerProfileProps> = ({ chat, presence, viewerId, origin, onClose, onSearch, onRefresh, onRefreshHistory }) => {
    const { t } = useTranslation();
    const data = usePeerProfile(chat.peerUserId, chat.avatarUrl);
    const history = useChatHistorySearch(chat.id);
    const [detailsOpen, setDetailsOpen] = useState(false);
    const label = data.labels;
    const profile = data.profile;
    const username = profile ? profile.username : chat.peerUsername;
    const details: ProfileDetail[] = [];
    if (username) details.push({ label: label('username'), value: `@${username}`, onCopy: () => { void data.copy(`@${username}`); }, copyLabel: label('copyUsername') });
    details.push({ label: label('userId'), value: chat.peerUserId, onCopy: () => { void data.copy(chat.peerUserId); }, copyLabel: label('copyId') });
    if (profile?.status) details.push({ label: label('status'), value: profile.status });
    if (profile?.bio) details.push({ label: label('bio'), value: profile.bio });
    const attachments = profileAttachments(history.history);
    const items = (media: boolean) => attachments.filter(({ attachment }) => media ? attachment.kind !== 'file' : attachment.kind === 'file')
        .map(({ attachment, createdAt }) => ({ id: attachment.id, content: <PeerProfileAttachment key={attachment.id} chatId={chat.id} attachment={attachment} createdAt={createdAt} /> }));
    return <>
        <MobilePeerProfile displayName={profile?.displayName || chat.title} avatars={data.avatars}
            presenceLabel={formatPresenceLabel(presence, t)} origin={origin} onClose={onClose}
            labels={{ title: label('title'), close: label('close'), actions: label('actions'), photos: label('photos'),
                previousPhoto: label('previousPhoto'), nextPhoto: label('nextPhoto'), photoPosition: label('photoPosition'),
                expandPhoto: label('expandPhoto'), collapsePhoto: label('collapsePhoto'), loading: label('loading'), error: label('error'), retry: label('retry') }}
            loading={data.loading} error={data.error} notice={data.notice} onRetry={data.retry} details={details}
            actions={[
                { id: 'message', label: label('message'), onClick: onClose },
                { id: 'contact', label: label(data.saved ? 'savedContact' : 'contact'), active: data.saved ?? false,
                    disabled: data.pending || data.saved === null, onClick: () => { void data.toggleContact(); } },
                { id: 'search', label: label('search'), onClick: onSearch },
                { id: 'more', label: label('more'), onClick: () => setDetailsOpen(true) },
            ]}
            attachments={{ media: items(true), files: items(false), mediaLabel: label('media'), filesLabel: label('files'),
                emptyLabel: label('empty'), loadingLabel: label('loadingMedia'), errorLabel: label('mediaFailed'), moreLabel: label('loadMore'),
                loading: history.loading, error: history.error, hasMore: Boolean(history.cursor), onLoadMore: () => { void history.loadMore(); } }} />
        {detailsOpen ? <RoomDetailsDialog chat={chat} viewerId={viewerId} onClose={() => setDetailsOpen(false)}
            onRefresh={onRefresh} onRefreshHistory={onRefreshHistory} /> : null}
    </>;
};
