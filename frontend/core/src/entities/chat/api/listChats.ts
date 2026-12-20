import { activeEncryptionUser, decryptChatPreview } from '@/entities/message/lib/chatEncryption';
import type { Chat, ChatMemberRole } from '../model/types';
import { getUser } from '@/entities/user/api/getUser';
import type { UserProfile } from '@/entities/user/model/types';
import { chatRequest } from '@/shared/api';

export interface RoomResponse {
    id: string;
    type: Chat['type'];
    created_by?: string;
    name?: string;
    member_ids: string[];
    members?: Array<{ user_id: string; role: ChatMemberRole }>;
    message_ttl_seconds?: number;
    last_message?: {
        content?: string;
        encrypted_content?: string;
        sender_id?: string;
        kind?: string;
        created_at: string;
        expires_at?: string;
    };
    created_at: string;
    unread_count: number;
    last_read_at?: string | null;
    peer_last_read_at?: string | null;
}

function formatUserTitle(user: UserProfile | null | undefined, fallbackId: string): string {
    if (!user) return fallbackId;
    return user.displayName || user.username || fallbackId;
}

export async function mapRooms(rooms: RoomResponse[], ownUserId: string): Promise<Chat[]> {
    activeEncryptionUser(ownUserId);

    const peerIds = [
        ...new Set(
            rooms.filter((room) => room.type === 'direct' || !room.name).flatMap((room) =>
                room.member_ids.filter((id) => id !== ownUserId),
            ),
        ),
    ];

    const profiles = await Promise.all(
        peerIds.map(async (id) => {
            try {
                return [id, await getUser(id)] as const;
            } catch {
                return [id, null] as const;
            }
        }),
    );
    const profileById = new Map(profiles);

    const chats = await Promise.all(rooms.map(async (room) => {
        const peers = room.member_ids.filter((id) => id !== ownUserId);
        const firstPeer = room.type === 'direct' && peers[0] ? profileById.get(peers[0]) : null;

        const last = room.last_message;
        let lastMessage: string | null = last?.content ?? '';
        if (last?.encrypted_content) {
            lastMessage = last.sender_id
                ? await decryptChatPreview(room.id, ownUserId, last.sender_id, last.encrypted_content)
                : null;
        }

        return {
            id: room.id,
            type: room.type,
            createdBy: room.created_by,
            peerUserId: room.type === 'direct' ? (peers[0] ?? '') : '',
            memberIds: room.member_ids,
            members: room.members?.map(({ user_id: userId, role }) => ({ userId, role })),
            messageTtlSeconds: room.message_ttl_seconds ?? 0,
            title:
                room.name ||
                peers.map((id) => formatUserTitle(profileById.get(id), id)).join(', ') ||
                'Chat',
            avatarUrl: firstPeer?.avatar || null,
            peerUsername: firstPeer?.username || null,
            peerStatus: firstPeer?.status || undefined,
            lastMessage: lastMessage ?? '',
            lastMessageDecryptionUnavailable: lastMessage === null,
            lastMessageKind: room.last_message?.kind,
            lastMessageAt: room.last_message?.created_at ?? room.created_at,
            lastMessageExpiresAt: room.last_message?.expires_at,
            unreadCount: room.unread_count,
            lastReadAt: room.last_read_at ?? null,
            peerLastReadAt: room.peer_last_read_at ?? null,
        };
    }));
    activeEncryptionUser(ownUserId);
    return chats;
}

export async function listChats(signal?: AbortSignal): Promise<Chat[]> {
    const ownUserId = activeEncryptionUser();
    const chats = new Map<string, Chat>();
    const cursors = new Set<string>();
    let path = '/v1/rooms';
    while (true) {
        const page = await chatRequest<{ items: RoomResponse[]; next_cursor?: string }>(path, { signal });
        if (signal?.aborted) return [];
        // Resolve profiles and decrypt previews one page at a time. A room can
        // move back across the cursor when its latest message expires.
        const items = await mapRooms(page.items.filter(room => !chats.has(room.id)), ownUserId);
        if (signal?.aborted) return [];
        for (const chat of items) chats.set(chat.id, chat);
        const cursor = page.next_cursor;
        if (!cursor || cursors.has(cursor)) break;
        cursors.add(cursor);
        path = `/v1/rooms?cursor=${encodeURIComponent(cursor)}`;
    }
    return [...chats.values()];
}
