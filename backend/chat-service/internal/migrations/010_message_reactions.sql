CREATE TABLE IF NOT EXISTS chat_message_reactions (
    
    message_id UUID NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
    user_id    TEXT NOT NULL,
    reaction   TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (message_id, user_id)
);

CREATE INDEX IF NOT EXISTS chat_message_reactions_message_idx
    ON chat_message_reactions (message_id);
