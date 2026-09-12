'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
    CHATS_CHANGED_EVENT,
    listChats,
    notifyChatsChanged,
    type ChatPreview,
} from '@/entities/chat';
import type { UserProfile } from '@/entities/user';
import { ChatList } from '@/features/chat-list';
import { subscribeChatSocket } from '@/shared/api';
import { getAccessToken } from '@/shared/auth/accessToken';
import { useTranslation } from '@/shared/i18n';
import { Button, MessengerShell } from '@/shared/ui';
import {
    ChatSidebarHeader,
    EmptyChatList,
} from './ChatSidebarParts';
import { ProfilePane } from './ProfilePane';
import styles from './MessengerLayout.module.css';

interface MessengerLayoutProps {
    profile: UserProfile;
    children: ReactNode;
}

interface ChatListWsPayload {
    type?: string;
}

function getActiveChatId(pathname: string): string | null {
    const match = pathname.match(/^\/chats\/([^/]+)/);
    return match?.[1] ?? null;
}

export function MessengerLayout({ profile, children }: MessengerLayoutProps) {
    const { t } = useTranslation();
    const pathname = usePathname();
    const router = useRouter();
    const activeChatId = getActiveChatId(pathname);
    const [chats, setChats] = useState<ChatPreview[]>([]);
    const [isProfileOpened, setProfileOpened] = useState(false);
    const isFriendsSearch = pathname.startsWith('/friends');
    const showPaneOnMobile = Boolean(activeChatId) || isFriendsSearch;
    const chatsChangedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        let active = true;
        const refresh = () => {
            void listChats()
                .then((items) => {
                    if (active) setChats(items);
                })
                .catch(() => {
                    if (active) setChats([]);
                });
        };
        refresh();
        window.addEventListener(CHATS_CHANGED_EVENT, refresh);
        return () => {
            active = false;
            window.removeEventListener(CHATS_CHANGED_EVENT, refresh);
        };
    }, []);

    useEffect(() => {
        const token = getAccessToken();
        if (!token) return;

        const scheduleRefresh = () => {
            if (chatsChangedTimerRef.current) {
                clearTimeout(chatsChangedTimerRef.current);
            }
            chatsChangedTimerRef.current = setTimeout(() => {
                chatsChangedTimerRef.current = null;
                notifyChatsChanged();
            }, 300);
        };

        const unsubscribe = subscribeChatSocket(token, (rawData) => {
            try {
                const payload = JSON.parse(rawData) as ChatListWsPayload;
                if (
                    payload.type === 'message.created' ||
                    payload.type === 'message.read'
                ) {
                    scheduleRefresh();
                }
            } catch {
                // Ignore malformed transport events.
            }
        });

        return () => {
            if (chatsChangedTimerRef.current) {
                clearTimeout(chatsChangedTimerRef.current);
                chatsChangedTimerRef.current = null;
            }
            unsubscribe();
        };
    }, []);

    return (
        <MessengerShell className={styles.shell}>
            <aside
                className={[
                    styles.sidebar,
                    showPaneOnMobile ? styles.sidebarHiddenOnMobile : '',
                ]
                    .filter(Boolean)
                    .join(' ')}
            >
                <ChatSidebarHeader
                    profile={profile}
                    onOpenProfile={() => setProfileOpened(true)}
                />
                {chats.length === 0 ? (
                    <EmptyChatList
                        action={
                            <Button
                                type="button"
                                variant="primary"
                                onClick={() => router.push('/friends/search')}
                            >
                                {t('messenger.findFriends')}
                            </Button>
                        }
                    />
                ) : (
                    <ChatList chats={chats} activeChatId={activeChatId} />
                )}
            </aside>
            <main
                className={[
                    styles.pane,
                    showPaneOnMobile ? '' : styles.paneHiddenOnMobile,
                ]
                    .filter(Boolean)
                    .join(' ')}
            >
                {children}
            </main>
            <ProfilePane
                profile={profile}
                open={isProfileOpened}
                onClose={() => setProfileOpened(false)}
            />
        </MessengerShell>
    );
}
