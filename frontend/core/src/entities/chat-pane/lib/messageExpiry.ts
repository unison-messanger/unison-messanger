import type { Message } from '@/entities/message';

export function scheduleExpiry(at: number, onExpire: () => void): () => void {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
        const remaining = at - Date.now();
        if (remaining <= 0) {
            onExpire();
            return;
        }
        timer = setTimeout(tick, Math.min(remaining, 2_147_483_647));
    };
    timer = setTimeout(tick, Math.min(Math.max(at - Date.now(), 0), 2_147_483_647));
    return () => clearTimeout(timer);
}

export function getExpiredMessageIds(messages: Message[], now = Date.now()): Set<string> {
    const ids = new Set<string>();
    for (const { id, expiresAt, replyTo } of messages) {
        if (expiresAt && Date.parse(expiresAt) <= now) ids.add(id);
        if (replyTo?.expiresAt && Date.parse(replyTo.expiresAt) <= now) ids.add(replyTo.messageId);
    }
    return ids;
}

export function nextMessageExpiry(messages: Message[]): number | null {
    let next = Infinity;
    for (const { expiresAt, replyTo } of messages) {
        for (const expires of [expiresAt, replyTo?.expiresAt]) {
            if (!expires) continue;
            const expiry = Date.parse(expires);
            if (expiry < next) next = expiry;
        }
    }
    return Number.isFinite(next) ? next : null;
}

export function removeMessages(messages: Message[], ids: Set<string>): Message[] {
    if (ids.size === 0) return messages;
    return messages.filter(({ id }) => !ids.has(id)).map((message) =>
        message.replyTo && ids.has(message.replyTo.messageId) ? { ...message, replyTo: null } : message);
}
