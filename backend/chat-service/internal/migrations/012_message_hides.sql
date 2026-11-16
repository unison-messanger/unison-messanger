CREATE TABLE chat_message_hides (
    message_id UUID NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    PRIMARY KEY (message_id, user_id)
);
