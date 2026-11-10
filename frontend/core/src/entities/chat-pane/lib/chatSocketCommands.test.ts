import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendMessageRead } from './sendMessageRead';
import { sendTypingSet } from './sendTypingSet';

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('chat WebSocket command protocol', () => {
    function createSocket(readyState = 1) {
        vi.stubGlobal('WebSocket', { OPEN: 1 });
        const send = vi.fn();
        return {
            socket: { readyState, send } as unknown as WebSocket,
            send,
        };
    }

    it('sends read receipt fields at the top level expected by chat-service', () => {
        const { socket, send } = createSocket();

        expect(sendMessageRead(socket, 'room-1', 'message-1')).toBe(true);
        expect(JSON.parse(send.mock.calls[0][0])).toEqual({
            type: 'message.read',
            room_id: 'room-1',
            message_id: 'message-1',
        });
    });

    it.each([true, false])('sends a typing command with is_typing=%s', (isTyping) => {
        const { socket, send } = createSocket();

        sendTypingSet(socket, 'room-1', isTyping);

        expect(JSON.parse(send.mock.calls[0][0])).toEqual({
            type: 'typing.set',
            room_id: 'room-1',
            is_typing: isTyping,
        });
    });

    it.each([0, 2, 3])('allows HTTP fallback when the socket state is %s', (readyState) => {
        const { socket, send } = createSocket(readyState);

        expect(sendMessageRead(socket, 'room-1', 'message-1')).toBe(false);
        sendTypingSet(socket, 'room-1', true);

        expect(send).not.toHaveBeenCalled();
    });

    it('allows HTTP fallback before a socket exists', () => {
        expect(sendMessageRead(null, 'room-1', 'message-1')).toBe(false);
        expect(() => sendTypingSet(null, 'room-1', true)).not.toThrow();
    });
});
