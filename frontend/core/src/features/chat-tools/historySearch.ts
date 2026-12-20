import { getAccessToken } from 'auth/client';
import { subscribeChatSocket } from '@/shared/api';
import type { Message } from '@/entities/message';
import { decryptChatPreview } from '@/entities/message/lib/chatEncryption';
import { getUserIdFromAccessToken } from '@/entities/user/model/getUserIdFromAccessToken';
import { removeMessages } from '@/entities/chat-pane/lib/messageExpiry';

export function searchHistory(messages: Message[], query: string, locale: string, now = Date.now()) {
    const term = query.trim().toLocaleLowerCase(locale);
    if (!term) return [];
    return messages.filter(({ content, attachments, expiresAt, decryptionUnavailable }) =>
        !decryptionUnavailable && (!expiresAt || Date.parse(expiresAt) > now) &&
        (content.toLocaleLowerCase(locale).includes(term) ||
            attachments.some(({ fileName }) => fileName?.toLocaleLowerCase(locale).includes(term))));
}

export type HistoryChange = (items: Message[]) => Message[];

// The open search can contain pages older than the chat pane's last 100 messages.
// Apply edits and deletions there too without sending the search query to the server.
export function watchHistoryChanges(chatId: string, apply: (change: HistoryChange) => void) {
    const token = getAccessToken();
    const viewerId = token && getUserIdFromAccessToken(token);
    if (!token || !viewerId) return;
    let active = true;
    const unsubscribe = subscribeChatSocket(token, (raw) => {
        let event: { type?: string; data?: Record<string, unknown> };
        try {
            event = JSON.parse(raw);
        } catch {
            return;
        }
        if (event?.data?.room_id !== chatId) return;
        const { message_id, id, encrypted_content, sender_id, edited_at } = event.data;
        if (event.type === 'message.deleted' && typeof message_id === 'string') {
            apply((items) => removeMessages(items, new Set([message_id])));
        }
        if (event.type !== 'message.updated' || typeof id !== 'string' || typeof sender_id !== 'string' ||
            typeof edited_at !== 'string' || typeof encrypted_content !== 'string') return;

        // Hide the old text immediately. A later edit or deletion wins even if
        // decryption finishes out of order.
        apply(items => items.map(item => item.id === id && item.senderId === sender_id
            ? { ...item, editedAt: edited_at, content: '', decryptionUnavailable: true } : item));
        void decryptChatPreview(chatId, viewerId, sender_id, encrypted_content).then(content => {
            if (!active || content === null) return;
            apply(items => items.map(item => item.id === id && item.senderId === sender_id && item.editedAt === edited_at
                ? { ...item, content, decryptionUnavailable: false } : item));
        });
    });
    return () => {
        active = false;
        unsubscribe();
    };
}
