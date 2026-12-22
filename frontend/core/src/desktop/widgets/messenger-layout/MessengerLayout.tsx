import { CreateGroupDialog } from '@/desktop/components/contact-flows/CreateGroupDialog';
import { Suspense, useState, type ReactNode, type FC } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ChatList } from '../../components/chat-list';
import type { UserProfile } from '@/entities/user';
import { getActiveChatId, useMessengerChats } from '@/features/chat-list/lib/useMessengerChats';
import { useTranslation } from '@/shared/i18n';
import { AuthLoading, Button, DesktopMessengerFrame, Text } from '@unison-messanger/ui-kit';
import { ChatSidebarHeader, EmptyChatList } from './ChatSidebarParts';
import { ChatSidebarSearchResults } from './ChatSidebarSearchResults';
import { ProfilePane } from './ProfilePane';

interface MessengerLayoutProps {
    profile: UserProfile;
    children: ReactNode;
}

export const MessengerLayout: FC<MessengerLayoutProps> = ({ profile, children }) => {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const activeChatId = getActiveChatId(pathname);
    const chats = useMessengerChats(profile.id);
    const [isProfileOpened, setProfileOpened] = useState(false);
    const [isGroupDialogOpened, setGroupDialogOpened] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const isSearchActive = searchQuery.trim().length > 0;

    return (
        <DesktopMessengerFrame
            sidebarContentKey={isProfileOpened ? 'profile' : 'chats'}
            sidebar={isProfileOpened ? <ProfilePane profile={profile} open onClose={() => setProfileOpened(false)} /> : <>
                <ChatSidebarHeader
                    profile={profile}
                    searchQuery={searchQuery}
                    onSearchQueryChange={setSearchQuery}
                    onOpenProfile={() => setProfileOpened(true)}
                    onCreateGroup={() => setGroupDialogOpened(true)}
                />
                {isSearchActive ? (
                    <ChatSidebarSearchResults
                        query={searchQuery}
                        chats={chats}
                        activeChatId={activeChatId}
                    />
                ) : chats.length === 0 ? (
                    <EmptyChatList
                        action={
                            <Button
                                type="button"
                                variant="primary"
                                onClick={() => navigate('/friends/search')}
                            >
                                <Text>{t('messenger.findFriends')}</Text>
                            </Button>
                        }
                    />
                ) : (
                    <ChatList chats={chats} activeChatId={activeChatId} />
                )}
            </>}
            overlay={<>
                {isGroupDialogOpened ? <CreateGroupDialog viewerId={profile.id}
                    onClose={() => setGroupDialogOpened(false)} /> : null}
            </>}
        >
            <Suspense fallback={<AuthLoading label={t('common.loading')} />}>
                {children}
            </Suspense>
        </DesktopMessengerFrame>
    );
}
