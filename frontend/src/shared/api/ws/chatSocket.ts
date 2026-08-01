import { getChatApiBaseUrl } from '@/shared/config';

export type ChatSocketMessageHandler = (rawData: string) => void;

let socket: WebSocket | null = null;
let socketToken: string | null = null;
let refCount = 0;
const handlers = new Set<ChatSocketMessageHandler>();

function createSocket(token: string): WebSocket {
    const url = new URL('/ws', getChatApiBaseUrl());
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const next = new WebSocket(url, ['bearer', token]);

    next.onmessage = (event) => {
        const rawData = String(event.data);
        for (const handler of handlers) {
            handler(rawData);
        }
    };

    next.onclose = () => {
        if (socket === next) {
            socket = null;
            socketToken = null;
        }
    };

    return next;
}

function ensureSocket(token: string): WebSocket {
    if (
        socket &&
        socketToken === token &&
        (socket.readyState === WebSocket.OPEN ||
            socket.readyState === WebSocket.CONNECTING)
    ) {
        return socket;
    }

    socket?.close();
    socket = createSocket(token);
    socketToken = token;
    return socket;
}

/** Layout-level messenger WebSocket for chat list realtime updates. */
export function subscribeChatSocket(
    token: string,
    onMessage: ChatSocketMessageHandler,
): () => void {
    handlers.add(onMessage);
    ensureSocket(token);
    refCount += 1;

    return () => {
        handlers.delete(onMessage);
        refCount = Math.max(0, refCount - 1);
        if (refCount === 0) {
            socket?.close();
            socket = null;
            socketToken = null;
        }
    };
}
