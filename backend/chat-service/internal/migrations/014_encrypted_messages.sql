CREATE TABLE chat_encryption_keys (
    user_id TEXT NOT NULL,
    key_id TEXT NOT NULL UNIQUE CHECK (length(key_id) = 43),
    public_key TEXT NOT NULL CHECK (length(public_key) = 122),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMPTZ,
    PRIMARY KEY (user_id, key_id)
);

CREATE INDEX chat_encryption_keys_active_user_idx
    ON chat_encryption_keys (user_id, key_id) WHERE revoked_at IS NULL;

ALTER TABLE chat_messages
    ADD COLUMN encrypted_content TEXT,
    ADD COLUMN sender_key_id TEXT REFERENCES chat_encryption_keys(key_id),
    ADD CONSTRAINT chat_messages_encrypted_content_check
        CHECK (
            (encrypted_content IS NULL AND sender_key_id IS NULL)
            OR (encrypted_content IS NOT NULL AND sender_key_id IS NOT NULL AND content = ''
                AND length(encrypted_content) BETWEEN 1 AND 393216)
        );

CREATE INDEX chat_messages_room_sender_key_idx
    ON chat_messages (room_id, sender_key_id)
    WHERE sender_key_id IS NOT NULL AND deleted_at IS NULL;

CREATE TABLE chat_expired_media (
    media_key TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE chat_room_uploads (
    media_key TEXT PRIMARY KEY,
    room_id UUID NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
    owner_id TEXT NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes BETWEEN 17 AND 33554432),
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX chat_room_uploads_uploaded_at_idx ON chat_room_uploads (uploaded_at);
