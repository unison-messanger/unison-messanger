import type { UserProfile } from '@/entities/user';
import type { Message } from '@/entities/message';
import { apiRequest } from '@/shared/api';

export function profileAvatars(profile: UserProfile | null, fallback?: string | null) {
    const current = profile ? profile.avatar : fallback;
    const avatars = [...(profile?.avatars ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const urls = new Set<string>();
    return [...(current ? [{ id: 'current', url: current }] : []), ...avatars]
        .filter(avatar => {
            if (!avatar.url || urls.has(avatar.url)) return false;
            urls.add(avatar.url);
            return true;
        }).map(avatar => ({ id: avatar.id, src: avatar.url }));
}

export function profileAttachments(messages: Message[], now = Date.now()) {
    return messages.filter(message => !message.decryptionUnavailable && (!message.expiresAt || Date.parse(message.expiresAt) > now))
        .slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .flatMap(message => message.attachments.map(attachment => ({ attachment, createdAt: message.createdAt, messageId: message.id })))
        .filter(({ attachment }) => ['image', 'video', 'file'].includes(attachment.kind));
}

export async function isSavedContact(userId: string, signal?: AbortSignal): Promise<boolean> {
    let cursor = '';
    const visited = new Set<string>();
    do {
        const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
        const page = await apiRequest<{ items: Array<{ id: string }>; nextCursor?: string }>(`/users/me/contacts${query}`, { signal });
        if (page.items.some(item => item.id === userId)) return true;
        cursor = page.nextCursor ?? '';
        if (cursor && visited.has(cursor)) throw new Error('Repeated contact cursor');
        visited.add(cursor);
    } while (cursor && !signal?.aborted);
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    return false;
}
