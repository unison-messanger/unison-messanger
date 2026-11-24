import type { Chat } from '../model/types';
import { getUser } from '@/entities/user/api/getUser';
import { getCurrentAvatarUrl } from '@/entities/user/model/getCurrentAvatarUrl';
import type { UserProfile } from '@/entities/user/model/types';
import { getUserIdFromAccessToken } from '@/entities/user/model/getUserIdFromAccessToken';
import { chatRequest } from '@/shared/api';
import { getAccessToken } from 'auth/client';

interface RoomResponse {
    id: string;
    type: Chat['type'];
    name?: string;
    member_ids: string[];
    last_message?: { content?: string; kind?: string; created_at: string };
    created_at: string;
    unread_count: number;
    last_read_at?: string | null;
    peer_last_read_at?: string | null;
}

function formatUserTitle(user: UserProfile | null | undefined, fallbackId: string): string {
    if (!user) return fallbackId;
    return user.displayName || user.username || fallbackId;
}

export async function listChats(): Promise<Chat[]> {
    const page = await chatRequest<{ items: RoomResponse[] }>('/v1/rooms');
    const token = getAccessToken();
    const ownUserId = token ? getUserIdFromAccessToken(token) : null;

    const peerIds = [
        ...new Set(
            page.items.flatMap((room) =>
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

    return page.items.map((room) => {
        const peers = room.member_ids.filter((id) => id !== ownUserId);
        const firstPeer = peers[0] ? profileById.get(peers[0]) : null;

        return {
            id: room.id,
            type: room.type,
            peerUserId: peers[0] ?? '',
            memberIds: room.member_ids,
            title:
                room.name ||
                peers.map((id) => formatUserTitle(profileById.get(id), id)).join(', ') ||
                'Chat',
            avatarUrl: getCurrentAvatarUrl(firstPeer) ?? null,
            peerUsername: firstPeer?.username || null,
            lastMessage: room.last_message?.content ?? '',
            lastMessageKind: room.last_message?.kind,
            lastMessageAt: room.last_message?.created_at ?? room.created_at,
            unreadCount: room.unread_count,
            lastReadAt: room.last_read_at ?? null,
            peerLastReadAt: room.peer_last_read_at ?? null,
        };
    });
}
