-- The user explicitly selected a clean E2EE cutover. Existing plaintext
-- messages are intentionally destroyed and must not be backed up.
TRUNCATE TABLE chat_messages CASCADE;

DROP TABLE IF EXISTS chat_message_attachments;

ALTER TABLE chat_messages
    DROP COLUMN IF EXISTS content,
    DROP COLUMN IF EXISTS kind,
    ADD COLUMN sender_device_id TEXT NOT NULL,
    ADD COLUMN protocol TEXT NOT NULL DEFAULT 'm.megolm.v1.aes-sha2',
    ADD COLUMN event_type TEXT NOT NULL DEFAULT 'm.room.encrypted',
    ADD COLUMN ciphertext JSONB NOT NULL;

ALTER TABLE chat_messages
    ADD CONSTRAINT chat_messages_ciphertext_size_check
    CHECK (octet_length(ciphertext::text) BETWEEN 2 AND 65536);
