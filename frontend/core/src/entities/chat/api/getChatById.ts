import type { Chat } from '../model/types';
import { listChats } from './listChats';

export async function getChatById(chatId: string): Promise<Chat | null> {
    return (await listChats()).find((chat) => chat.id === chatId) ?? null;
}
