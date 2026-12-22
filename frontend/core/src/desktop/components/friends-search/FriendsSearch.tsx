import type { FC } from 'react';
import { DesktopContactsView } from '@unison-messanger/ui-kit';
import { useContactsPage } from '@/features/contact-flows/useContactsPage';
import { CreateGroupDialog } from '../contact-flows/CreateGroupDialog';
export const FriendsSearch: FC = () => {
    const { view, groupOpened, viewerId, closeGroup } = useContactsPage();
    return <>
        <DesktopContactsView {...view} />
        {groupOpened && viewerId ? <CreateGroupDialog viewerId={viewerId} onClose={closeGroup} /> : null}
    </>;
};
