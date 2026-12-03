ALTER TABLE accounts ADD COLUMN blocked_at TIMESTAMPTZ;

CREATE TABLE abuse_reports (
    id UUID PRIMARY KEY,
    reporter_id TEXT NOT NULL,
    target_user_id TEXT NOT NULL,
    reason TEXT NOT NULL CHECK (reason IN ('spam', 'harassment', 'other')),
    outcome TEXT CHECK (outcome IN ('confirmed', 'dismissed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at TIMESTAMPTZ,
    reviewed_by TEXT,
    CHECK (reporter_id <> target_user_id),
    CHECK ((outcome IS NULL AND reviewed_at IS NULL AND reviewed_by IS NULL)
        OR (outcome IS NOT NULL AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL))
);

CREATE UNIQUE INDEX abuse_reports_open_reason_key ON abuse_reports (reporter_id, target_user_id, reason)
    WHERE outcome IS NULL;

-- Retain account identifiers for audit purposes after an account is deleted.
CREATE TABLE security_audit_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source TEXT NOT NULL,
    action TEXT NOT NULL,
    actor_id TEXT NOT NULL DEFAULT '',
    target_id TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE FUNCTION audit_account_registration() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO security_audit_events (source, action, actor_id)
    VALUES ('auth', 'account.created', NEW.id);
    RETURN NEW;
END;
$$;

CREATE TRIGGER account_registration_event AFTER INSERT ON accounts
    FOR EACH ROW EXECUTE FUNCTION audit_account_registration();
