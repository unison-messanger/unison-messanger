import { useBottomSheet } from '@/entities/bdui';
import type { UserProfile } from '@/entities/user';
import {
    getActiveChatId,
    useMessengerChats,
} from '@/features/chat-list/lib/useMessengerChats';
import { useTranslation } from '@/shared/i18n';
import { AuthLoading, Button, MobileMessengerFrame, Text } from '@unison-messanger/ui-kit';
import { Suspense, useState, type ReactNode, type FC } from 'react';
import { useLocation, useNavigate, useOutlet } from 'react-router';
import { ChatList } from '../../components/chat-list';
import { BottomOptions } from '../bottom-sheet/BottomSheet';
import { ChatSidebarHeader, EmptyChatList } from './ChatSidebarParts';
import { ChatSidebarSearchResults } from './ChatSidebarSearchResults';

interface MessengerLayoutProps {
    profile: UserProfile;
    children: ReactNode;
}

export const MessengerLayout: FC<MessengerLayoutProps> = ({ profile }) => {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const outlet = useOutlet();
    const activeChatId = getActiveChatId(pathname);
    const chats = useMessengerChats(profile.id);
    const options = useBottomSheet();
    const [searchQuery, setSearchQuery] = useState('');
    const isSearchActive = searchQuery.trim().length > 0;
    const isFriendsSearch = pathname.startsWith('/friends') || pathname === '/contacts';
    const showPane = Boolean(activeChatId) || isFriendsSearch || pathname === '/settings';

    return (
        <MobileMessengerFrame
            showPane={showPane}
            showBottomNavigationWithPane={pathname === '/settings'}
            wallpaperPane={Boolean(activeChatId)}
            sidebar={
                <>
                    <ChatSidebarHeader
                        searchQuery={searchQuery}
                        onSearchQueryChange={setSearchQuery}
                        onCompose={() => navigate('/contacts')}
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
                </>
            }
            bottomNavigation={<BottomOptions options={options} />}
        >
            <Suspense fallback={<AuthLoading label={t('common.loading')} />}>
                {outlet}
            </Suspense>
        </MobileMessengerFrame>
    );
};
