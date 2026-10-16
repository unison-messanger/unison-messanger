import { useBottomSheet } from '@/entities/bdui';
import type { UserProfile } from '@/entities/user';
import {
    getActiveChatId,
    useMessengerChats,
} from '@/features/chat-list/lib/useMessengerChats';
import { useTranslation } from '@/shared/i18n';
import { Button, MessengerShell } from '@/shared/ui';
import { useEffect, useRef, useState, type ReactNode, type FC } from 'react';
import { useLocation, useNavigate, useOutlet } from 'react-router';
import { ChatList } from '../../components/chat-list';
import { BottomOptions } from '../bottom-sheet/BottomSheet';
import { ChatSidebarHeader, EmptyChatList } from './ChatSidebarParts';
import { ChatSidebarSearchResults } from './ChatSidebarSearchResults';
import chrome from './messengerChrome.module.css';
import styles from './MessengerLayout.module.css';
import { ProfilePane } from './ProfilePane';

const PANE_SLIDE_MS = 320;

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
    const chats = useMessengerChats();
    const options = useBottomSheet();
    const [isProfileOpened, setProfileOpened] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const isSearchActive = searchQuery.trim().length > 0;
    const [slideReady, setSlideReady] = useState(false);
    const isFriendsSearch = pathname.startsWith('/friends');
    const showPane = Boolean(activeChatId) || isFriendsSearch;
    const [keepPaneContent, setKeepPaneContent] = useState(showPane);
    const paneContentRef = useRef<ReactNode>(outlet);

    if (showPane) {
        paneContentRef.current = outlet;
    }

    useEffect(() => {
        setSlideReady(true);
    }, []);

    useEffect(() => {
        if (showPane) {
            setKeepPaneContent(true);
            return;
        }

        const timeout = window.setTimeout(() => {
            setKeepPaneContent(false);
            paneContentRef.current = null;
        }, PANE_SLIDE_MS);

        return () => window.clearTimeout(timeout);
    }, [showPane]);

    return (
        <MessengerShell className={styles.shell}>
            <div className={styles.stage}>
                <div
                    className={[
                        styles.track,
                        slideReady ? styles.trackReady : '',
                        showPane ? styles.trackOpen : '',
                    ]
                        .filter(Boolean)
                        .join(' ')}
                >
                    <aside
                        className={styles.sidebar}
                        aria-hidden={showPane}
                        inert={showPane}
                    >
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
                                        onClick={() =>
                                            navigate('/friends/search')
                                        }
                                    >
                                        {t('messenger.findFriends')}
                                    </Button>
                                }
                            />
                        ) : (
                            <ChatList
                                chats={chats}
                                activeChatId={activeChatId}
                            />
                        )}
                    </aside>
                    <main
                        className={[
                            styles.pane,
                            activeChatId ? chrome.shell : '',
                        ]
                            .filter(Boolean)
                            .join(' ')}
                        aria-hidden={!showPane}
                        inert={!showPane}
                    >
                        {showPane
                            ? outlet
                            : keepPaneContent
                              ? paneContentRef.current
                              : null}
                    </main>
                </div>
            </div>
            <ProfilePane
                profile={profile}
                open={isProfileOpened}
                onClose={() => setProfileOpened(false)}
            />
            {showPane ? null : <BottomOptions options={options} />}
        </MessengerShell>
    );
}
