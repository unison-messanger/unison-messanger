export function sendTypingSet(
    socket: WebSocket | null,
    roomId: string,
    isTyping: boolean,
): void {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
        return;
    }

    socket.send(
        JSON.stringify({
            type: 'typing.set',
            room_id: roomId,
            is_typing: isTyping,
        }),
    );
}
