import type { FC } from 'react';
import { DesktopGroupCreateView } from '@unison-messanger/ui-kit';
import { useCreateGroup } from '@/features/contact-flows/useCreateGroup';
interface Props { viewerId: string; onClose: () => void }
export const CreateGroupDialog: FC<Props> = ({ viewerId, onClose }) => {
    const props = useCreateGroup(viewerId, onClose);
    return <DesktopGroupCreateView {...props} />;
};
