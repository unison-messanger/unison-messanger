import type { FC } from 'react';
import { MobileGroupCreateView } from '@unison-messanger/ui-kit';
import { useCreateGroup } from '@/features/contact-flows/useCreateGroup';
interface Props { viewerId: string; onClose: () => void }
export const CreateGroupDialog: FC<Props> = ({ viewerId, onClose }) => {
    const props = useCreateGroup(viewerId, onClose);
    return <MobileGroupCreateView {...props} />;
};
