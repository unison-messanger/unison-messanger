CREATE TABLE IF NOT EXISTS chat_message_replies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
    reply_id UUID NOT NULL REFERENCES chat_messages(id),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_message_replies_message_id ON chat_message_replies(message_id);
CREATE INDEX IF NOT EXISTS idx_chat_message_replies_reply_id ON chat_message_replies(reply_id);