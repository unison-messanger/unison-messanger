CREATE TABLE e2ee_devices (
    user_id TEXT NOT NULL,
    matrix_user_id TEXT NOT NULL,
    device_id TEXT NOT NULL,
    device_keys JSONB NOT NULL,
    display_name TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    PRIMARY KEY (user_id, device_id),
    UNIQUE (matrix_user_id, device_id)
);

CREATE INDEX e2ee_devices_matrix_user_idx
    ON e2ee_devices (matrix_user_id)
    WHERE deleted_at IS NULL;

CREATE TABLE e2ee_one_time_keys (
    user_id TEXT NOT NULL,
    device_id TEXT NOT NULL,
    key_id TEXT NOT NULL,
    key_data JSONB NOT NULL,
    is_fallback BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    claimed_at TIMESTAMPTZ,
    PRIMARY KEY (user_id, device_id, key_id),
    FOREIGN KEY (user_id, device_id)
        REFERENCES e2ee_devices(user_id, device_id) ON DELETE CASCADE
);

CREATE INDEX e2ee_one_time_keys_available_idx
    ON e2ee_one_time_keys (user_id, device_id, is_fallback, created_at)
    WHERE claimed_at IS NULL;

CREATE TABLE e2ee_cross_signing_keys (
    user_id TEXT NOT NULL,
    key_type TEXT NOT NULL CHECK (key_type IN ('master', 'self_signing', 'user_signing')),
    key_id TEXT NOT NULL,
    key_data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, key_type)
);

CREATE TABLE e2ee_signed_keys (
    owner_user_id TEXT NOT NULL,
    key_id TEXT NOT NULL,
    key_data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (owner_user_id, key_id)
);

CREATE TABLE e2ee_to_device_events (
    id BIGSERIAL PRIMARY KEY,
    sender_user_id TEXT NOT NULL,
    recipient_matrix_user_id TEXT NOT NULL,
    recipient_device_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    txn_id TEXT NOT NULL,
    content JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    delivered_at TIMESTAMPTZ,
    UNIQUE (sender_user_id, txn_id, recipient_matrix_user_id, recipient_device_id)
);

CREATE INDEX e2ee_to_device_pending_idx
    ON e2ee_to_device_events (recipient_matrix_user_id, recipient_device_id, id)
    WHERE delivered_at IS NULL;

CREATE TABLE e2ee_key_backups (
    user_id TEXT NOT NULL,
    version TEXT NOT NULL,
    algorithm TEXT NOT NULL,
    auth_data JSONB NOT NULL,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    etag BIGINT NOT NULL DEFAULT 0,
    count BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, version)
);

CREATE TABLE e2ee_backup_keys (
    user_id TEXT NOT NULL,
    version TEXT NOT NULL,
    room_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    key_data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, version, room_id, session_id),
    FOREIGN KEY (user_id, version)
        REFERENCES e2ee_key_backups(user_id, version) ON DELETE CASCADE
);
