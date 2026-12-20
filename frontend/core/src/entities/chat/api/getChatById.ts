import type { Chat } from '../model/types';
import { activeEncryptionUser } from '@/entities/message/lib/chatEncryption';
import { chatRequest, isApiError } from '@/shared/api';
import { mapRooms, type RoomResponse } from './listChats';

export async function getChatById(chatId: string): Promise<Chat | null> {
    try {
        const ownUserId = activeEncryptionUser();
        const room = await chatRequest<RoomResponse>(`/v1/rooms/${encodeURIComponent(chatId)}`);
        const [chat] = await mapRooms([room], ownUserId);
        return chat;
    } catch (error) {
        if (isApiError(error) && (error.statusCode === 404 || error.statusCode === 403)) {
            return null;
        }
        throw error;
    }
}
