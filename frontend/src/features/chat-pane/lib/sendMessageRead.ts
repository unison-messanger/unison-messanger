export function sendMessageRead(
    socket: WebSocket | null,
    roomId: string,
    messageId: string,
): boolean {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
        return false;
    }

    socket.send(
        JSON.stringify({
            type: 'message.read',
            room_id: roomId,
            message_id: messageId,
        }),
    );
    return true;
}
