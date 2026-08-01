CREATE TABLE IF NOT EXISTS chat_rooms (
    id UUID PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('direct', 'group')),
    name TEXT,
    direct_key TEXT,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (
        (type = 'direct' AND direct_key IS NOT NULL) OR
        (type = 'group' AND direct_key IS NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS chat_rooms_direct_key_uidx
    ON chat_rooms (direct_key)
    WHERE direct_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS chat_room_members (
    room_id UUID NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS chat_room_members_user_room_idx
    ON chat_room_members (user_id, room_id);

CREATE TABLE IF NOT EXISTS chat_messages (
    id UUID PRIMARY KEY,
    room_id UUID NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
    sender_id TEXT NOT NULL,
    client_id TEXT,
    content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 4000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    edited_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS chat_messages_sender_client_uidx
    ON chat_messages (room_id, sender_id, client_id)
    WHERE client_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS chat_messages_room_cursor_idx
    ON chat_messages (room_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS chat_messages_room_unread_idx
    ON chat_messages (room_id, created_at)
    WHERE deleted_at IS NULL;
