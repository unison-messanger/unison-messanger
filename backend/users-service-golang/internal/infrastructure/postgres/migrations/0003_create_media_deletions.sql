-- The queue survives profile deletion and can retry media removal independently.
CREATE TABLE avatar_media_deletions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id TEXT NOT NULL,
    key TEXT NOT NULL,
    available_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX avatar_media_deletions_due_idx ON avatar_media_deletions (available_at, id);
