DROP INDEX IF EXISTS chat_messages_sender_client_uidx;

CREATE UNIQUE INDEX chat_messages_sender_client_uidx
    ON chat_messages (room_id, sender_id, client_id)
    WHERE client_id IS NOT NULL;
