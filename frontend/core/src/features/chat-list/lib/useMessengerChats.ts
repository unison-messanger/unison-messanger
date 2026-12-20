import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
    CHATS_CHANGED_EVENT,
    listChats,
    notifyChatsChanged,
    type Chat,
} from '@/entities/chat';
import { scheduleExpiry } from '@/entities/chat-pane/lib/messageExpiry';
import { useNotificationPreferences, browserAlertsAvailable } from '@/features/notifications/notificationPreferences';
import { useTranslation } from '@/shared/i18n';
import { subscribeChatSocket } from '@/shared/api';
import { getAccessToken } from 'auth/client';

interface ChatListWsPayload {
    type?: string;
    data?: { room_id?: string; sender_id?: string };
}

export function useMessengerChats(viewerId?: string) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { unreadBadges, browserAlerts } = useNotificationPreferences(viewerId ?? null);
    const [chats, setChats] = useState<Chat[]>([]);
    const chatsChangedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const alertIncomingMessage = useEffectEvent((payload: ChatListWsPayload) => {
        const { room_id: roomId, sender_id: senderId } = payload.data ?? {};
        if (!viewerId || !roomId || !senderId || senderId === viewerId || !browserAlerts || !document.hidden ||
            !browserAlertsAvailable() || Notification.permission !== 'granted') return;
        try {
            const notification = new Notification(t('messenger.incomingMessageAlert'), { tag: `unison:${roomId}` });
            notification.onclick = () => {
                window.focus();
                void navigate(`/chats/${encodeURIComponent(roomId)}`);
                notification.close();
            };
        } catch {
            // Some platforms only support notifications through an installed app.
        }
    });

    useEffect(() => {
        let current: AbortController | undefined;
        const refresh = () => {
            current?.abort();
            current = new AbortController();
            const { signal } = current;
            void listChats(signal)
                .then((items) => {
                    if (!signal.aborted) setChats(items);
                })
                .catch(() => {
                    if (!signal.aborted) setChats([]);
                });
        };
        refresh();
        window.addEventListener(CHATS_CHANGED_EVENT, refresh);
        return () => {
            current?.abort();
            window.removeEventListener(CHATS_CHANGED_EVENT, refresh);
        };
    }, [viewerId]);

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
                if (payload.type === 'message.created') alertIncomingMessage(payload);
                if (
                    payload.type === 'ready' ||
                    payload.type === 'message.created' ||
                    payload.type === 'message.read' ||
                    payload.type === 'message.deleted' ||
                    payload.type === 'message.updated' ||
                    payload.type === 'room.updated' ||
                    payload.type === 'room.removed'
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

    useEffect(() => {
        const now = Date.now();
        let next = Infinity;
        for (const { lastMessageExpiresAt } of chats) {
            if (!lastMessageExpiresAt) continue;
            const expires = Date.parse(lastMessageExpiresAt);
            if (expires > now && expires < next) next = expires;
        }
        if (!Number.isFinite(next)) return;
        return scheduleExpiry(next, () => {
            const expiredAt = Date.now();
            setChats((items) => items.map((chat) => {
                if (!chat.lastMessageExpiresAt || Date.parse(chat.lastMessageExpiresAt) > expiredAt) return chat;
                return { ...chat, lastMessage: '', lastMessageKind: undefined, lastMessageExpiresAt: undefined, lastMessageDecryptionUnavailable: false };
            }));
            notifyChatsChanged();
        });
    }, [chats]);

    return useMemo(() => unreadBadges ? chats : chats.map((chat) => ({ ...chat, unreadCount: 0 })), [chats, unreadBadges]);
}

export function getActiveChatId(pathname: string): string | null {
    const match = pathname.match(/^\/chats\/([^/]+)/);
    return match?.[1] ?? null;
}
