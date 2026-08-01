import type { Message } from '@/entities/message';

export function isIncomingUnread(message: Message, lastReadAt: string | null): boolean {
    if (message.isMine) {
        return false;
    }
    if (!lastReadAt) {
        return true;
    }
    return new Date(message.createdAt).getTime() > new Date(lastReadAt).getTime();
}

export function maxReadAt(a: string | null, b: string | null): string | null {
    if (!a) {
        return b;
    }
    if (!b) {
        return a;
    }
    return new Date(a).getTime() >= new Date(b).getTime() ? a : b;
}

export function findFirstUnreadMessageId(
    messages: Message[],
    lastReadAt: string | null,
): string | null {
    const first = messages.find((message) => isIncomingUnread(message, lastReadAt));
    return first?.id ?? null;
}

export function applyPeerReadAt(messages: Message[], peerLastReadAt: string | null): Message[] {
    if (!peerLastReadAt) {
        return messages;
    }
    const peerReadTime = new Date(peerLastReadAt).getTime();
    return messages.map((message) => {
        if (!message.isMine) {
            return message;
        }
        const isRead = new Date(message.createdAt).getTime() <= peerReadTime;
        return message.isRead === isRead ? message : { ...message, isRead };
    });
}

export function isEntryFullyVisible(entry: IntersectionObserverEntry): boolean {
    const rootBounds = entry.rootBounds;
    if (!rootBounds || !entry.isIntersecting) {
        return false;
    }

    const rect = entry.boundingClientRect;
    const fullyInside =
        rect.top >= rootBounds.top - 1 && rect.bottom <= rootBounds.bottom + 1;

    if (fullyInside) {
        return true;
    }

    // Tall messages cannot fit entirely; treat "fills the viewport" as read.
    return (
        rect.height > rootBounds.height &&
        rect.top <= rootBounds.top + 1 &&
        rect.bottom >= rootBounds.bottom - 1
    );
}

export function pickLatestMessage(messages: Iterable<Message>): Message | null {
    let latest: Message | null = null;
    for (const message of messages) {
        if (
            !latest ||
            new Date(message.createdAt).getTime() > new Date(latest.createdAt).getTime()
        ) {
            latest = message;
        }
    }
    return latest;
}
