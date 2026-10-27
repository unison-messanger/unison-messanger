import { useState, type ReactNode, type FC } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ChatList } from '../../components/chat-list';
import type { UserProfile } from '@/entities/user';
import { getActiveChatId, useMessengerChats } from '@/features/chat-list/lib/useMessengerChats';
import { useTranslation } from '@/shared/i18n';
import { Button, MessengerShell } from '@/shared/ui';
import { ChatSidebarHeader, EmptyChatList } from './ChatSidebarParts';
import { ChatSidebarSearchResults } from './ChatSidebarSearchResults';
import { ProfilePane } from './ProfilePane';
import chrome from './messengerChrome.module.css';
import styles from './MessengerLayout.module.css';

interface MessengerLayoutProps {
    profile: UserProfile;
    children: ReactNode;
}

export const MessengerLayout: FC<MessengerLayoutProps> = ({ profile, children }) => {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const activeChatId = getActiveChatId(pathname);
    const chats = useMessengerChats();
    const [isProfileOpened, setProfileOpened] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const isSearchActive = searchQuery.trim().length > 0;

    return (
        <MessengerShell className={chrome.shell}>
            <aside className={styles.sidebar}>
                <ChatSidebarHeader
                    profile={profile}
                    searchQuery={searchQuery}
                    onSearchQueryChange={setSearchQuery}
                    onOpenProfile={() => setProfileOpened(true)}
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
                                {t('messenger.findFriends')}
                            </Button>
                        }
                    />
                ) : (
                    <ChatList chats={chats} activeChatId={activeChatId} />
                )}
            </aside>
            <main className={styles.pane}>{children}</main>
            <ProfilePane
                profile={profile}
                open={isProfileOpened}
                onClose={() => setProfileOpened(false)}
            />
        </MessengerShell>
    );
}
