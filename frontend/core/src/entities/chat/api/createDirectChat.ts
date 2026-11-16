import type { Chat } from '../model/types';
import { getUserIdFromAccessToken } from '@/entities/user/model/getUserIdFromAccessToken';
import { chatRequest } from '@/shared/api';
import { getAccessToken } from 'auth/client';
import { resolvePeersPresentation } from './resolvePeersPresentation';

interface RoomResponse {
    id: string;
    name?: string;
    member_ids: string[];
    last_message?: { content?: string; kind?: string; created_at: string };
    created_at: string;
    unread_count: number;
    last_read_at?: string | null;
    peer_last_read_at?: string | null;
}

export async function createDirectChat(peerUserId: string): Promise<Chat> {
    const room = await chatRequest<RoomResponse>('/v1/rooms', {
        method: 'POST',
        body: {
            type: 'direct',
            member_ids: [peerUserId],
        },
    });

    const token = getAccessToken();
    const ownUserId = token ? getUserIdFromAccessToken(token) : null;
    const peers = room.member_ids.filter((id) => id !== ownUserId);
    const peer = await resolvePeersPresentation(peers.length > 0 ? peers : [peerUserId]);

    return {
        id: room.id,
        type: 'direct',
        peerUserId: peers[0] ?? peerUserId,
        memberIds: room.member_ids,
        title: room.name || peer.title,
        avatarUrl: peer.avatarUrl,
        peerUsername: peer.username,
        lastMessage: room.last_message?.content ?? '',
        lastMessageKind: room.last_message?.kind,
        lastMessageAt: room.last_message?.created_at ?? room.created_at,
        unreadCount: room.unread_count,
        lastReadAt: room.last_read_at ?? null,
        peerLastReadAt: room.peer_last_read_at ?? null,
    };
}
