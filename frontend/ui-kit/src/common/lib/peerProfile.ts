import type { AvatarCarouselProps } from '../AvatarCarousel/src';
import type { ProfileAction } from '../ProfileActions/src';
import type { ProfileAttachmentsProps } from '../ProfileAttachments/src';
import type { ProfileDetail } from '../ProfileDetails/src';
import type { ProfileOrigin } from './profileTransition';

export interface PeerProfileProps {
    displayName: string;
    presenceLabel?: string | null;
    avatars: AvatarCarouselProps['avatars'];
    actions: ProfileAction[];
    details: ProfileDetail[];
    attachments?: ProfileAttachmentsProps;
    initiallyExpanded?: boolean;
    onEdit?: () => void;
    editLabel?: string;
    labels: {
        title: string;
        close: string;
        actions: string;
        photos: string;
        previousPhoto: string;
        nextPhoto: string;
        photoPosition: string;
        expandPhoto: string;
        collapsePhoto: string;
        loading: string;
        error: string;
        retry: string;
    };
    loading?: boolean;
    error?: string | null;
    notice?: string | null;
    onRetry: () => void;
    origin?: ProfileOrigin;
    onClose: () => void;
}
