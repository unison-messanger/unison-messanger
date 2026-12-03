CREATE TABLE IF NOT EXISTS account_second_factors (
    account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    sealed_secret BYTEA NOT NULL,
    setup_expires_at TIMESTAMPTZ NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    last_step BIGINT NOT NULL DEFAULT -1,
    recovery_digests BYTEA[] NOT NULL DEFAULT '{}'
);
