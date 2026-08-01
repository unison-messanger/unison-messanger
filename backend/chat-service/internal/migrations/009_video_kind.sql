-- Allow video as a first-class message/attachment kind (inline media).
ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_kind_check;
ALTER TABLE chat_messages
    ADD CONSTRAINT chat_messages_kind_check
    CHECK (kind IN ('text', 'image', 'video', 'file', 'voice'));

ALTER TABLE chat_message_attachments DROP CONSTRAINT IF EXISTS chat_message_attachments_kind_check;
ALTER TABLE chat_message_attachments
    ADD CONSTRAINT chat_message_attachments_kind_check
    CHECK (kind IN ('image', 'video', 'file', 'voice'));
