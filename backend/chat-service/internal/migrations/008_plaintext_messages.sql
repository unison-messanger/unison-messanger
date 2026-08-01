-- Reverse the E2EE cutover: restore plaintext messages and drop key-directory tables.
TRUNCATE TABLE chat_messages CASCADE;

ALTER TABLE chat_messages
    DROP CONSTRAINT IF EXISTS chat_messages_ciphertext_size_check;

ALTER TABLE chat_messages
    DROP COLUMN IF EXISTS sender_device_id,
    DROP COLUMN IF EXISTS protocol,
    DROP COLUMN IF EXISTS event_type,
    DROP COLUMN IF EXISTS ciphertext;

ALTER TABLE chat_messages
    ADD COLUMN IF NOT EXISTS content TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'text';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chat_messages_kind_check'
    ) THEN
        ALTER TABLE chat_messages
            ADD CONSTRAINT chat_messages_kind_check
            CHECK (kind IN ('text', 'image', 'file', 'voice'));
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chat_messages_content_len_check'
    ) THEN
        ALTER TABLE chat_messages
            ADD CONSTRAINT chat_messages_content_len_check
            CHECK (length(content) <= 4000);
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS chat_message_attachments (
    id UUID PRIMARY KEY,
    message_id UUID NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('image', 'file', 'voice')),
    media_key TEXT NOT NULL,
    url TEXT,
    mime_type TEXT NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 33554432),
    file_name TEXT,
    duration_ms INTEGER CHECK (duration_ms IS NULL OR (duration_ms > 0 AND duration_ms <= 600000)),
    width INTEGER CHECK (width IS NULL OR width > 0),
    height INTEGER CHECK (height IS NULL OR height > 0),
    sort_order SMALLINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS chat_message_attachments_message_idx
    ON chat_message_attachments (message_id, sort_order, id);

CREATE UNIQUE INDEX IF NOT EXISTS chat_message_attachments_message_key_uidx
    ON chat_message_attachments (message_id, media_key);

DROP TABLE IF EXISTS e2ee_backup_keys;
DROP TABLE IF EXISTS e2ee_key_backups;
DROP TABLE IF EXISTS e2ee_to_device_events;
DROP TABLE IF EXISTS e2ee_signed_keys;
DROP TABLE IF EXISTS e2ee_cross_signing_keys;
DROP TABLE IF EXISTS e2ee_one_time_keys;
DROP TABLE IF EXISTS e2ee_key_changes;
DROP TABLE IF EXISTS e2ee_devices;
