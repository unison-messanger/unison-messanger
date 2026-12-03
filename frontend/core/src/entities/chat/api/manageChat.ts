import { chatRequest } from '@/shared/api';
import type { ChatMemberRole } from '../model/types';
import type { RoomResponse } from './listChats';

export async function createGroupChat(name: string, memberIds: string[]): Promise<string> {
    const room = await chatRequest<RoomResponse>('/v1/rooms', {
        method: 'POST',
        body: { type: 'group', name, member_ids: memberIds },
    });
    return room.id;
}

function memberPath(chatId: string, userId: string) {
    return `/v1/rooms/${encodeURIComponent(chatId)}/members/${encodeURIComponent(userId)}`;
}

export async function setChatMember(chatId: string, userId: string, role: Exclude<ChatMemberRole, 'owner'>) {
    await chatRequest(memberPath(chatId, userId), { method: 'PUT', body: { role } });
}

export async function removeChatMember(chatId: string, userId: string) {
    await chatRequest(memberPath(chatId, userId), { method: 'DELETE' });
}

export async function setChatMessageTtl(chatId: string, seconds: number) {
    await chatRequest(`/v1/rooms/${encodeURIComponent(chatId)}/settings`, {
        method: 'PATCH',
        body: { message_ttl_seconds: seconds },
    });
}
