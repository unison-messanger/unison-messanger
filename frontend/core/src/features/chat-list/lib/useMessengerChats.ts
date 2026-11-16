import { useEffect, useRef, useState } from 'react';
import {
    CHATS_CHANGED_EVENT,
    listChats,
    notifyChatsChanged,
    type Chat,
} from '@/entities/chat';
import { subscribeChatSocket } from '@/shared/api';
import { getAccessToken } from 'auth/client';

interface ChatListWsPayload {
    type?: string;
}

export function useMessengerChats() {
    const [chats, setChats] = useState<Chat[]>([]);
    const chatsChangedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        let active = true;
        let latestRequest = 0;
        const refresh = () => {
            const request = ++latestRequest;
            void listChats()
                .then((items) => {
                    if (active && request === latestRequest) setChats(items);
                })
                .catch(() => {
                    if (active && request === latestRequest) setChats([]);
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
                    payload.type === 'ready' ||
                    payload.type === 'message.created' ||
                    payload.type === 'message.read' ||
                    payload.type === 'message.deleted'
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

    return chats;
}

export function getActiveChatId(pathname: string): string | null {
    const match = pathname.match(/^\/chats\/([^/]+)/);
    return match?.[1] ?? null;
}
