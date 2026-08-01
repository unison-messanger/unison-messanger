CREATE TABLE IF NOT EXISTS e2ee_key_changes (
    id BIGSERIAL PRIMARY KEY,
    matrix_user_id TEXT NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS e2ee_key_changes_recent_idx
    ON e2ee_key_changes (changed_at DESC, matrix_user_id);
