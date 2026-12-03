ALTER TABLE chat_room_members
    DROP CONSTRAINT chat_room_members_role_check,
    ADD CONSTRAINT chat_room_members_role_check CHECK (role IN ('owner', 'admin', 'member'));

ALTER TABLE chat_rooms
    ADD COLUMN message_ttl_seconds INTEGER NOT NULL DEFAULT 0
        CHECK (message_ttl_seconds BETWEEN 0 AND 2592000);

ALTER TABLE chat_messages
    ADD COLUMN expires_at TIMESTAMPTZ;

CREATE INDEX chat_messages_expiration_idx
    ON chat_messages (expires_at)
    WHERE expires_at IS NOT NULL AND deleted_at IS NULL;
