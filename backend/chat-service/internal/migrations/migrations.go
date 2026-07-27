package migrations

import (
	"context"
	_ "embed"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

const advisoryLockID int64 = 746328194

//go:embed 001_init.sql
var initialSchema string

//go:embed 002_message_idempotency_scope.sql
var messageIdempotencyScope string

//go:embed 003_text_user_ids.sql
var textUserIDs string

//go:embed 004_message_attachments.sql
var messageAttachments string

//go:embed 005_e2ee_keys.sql
var e2eeKeys string

//go:embed 006_opaque_messages.sql
var opaqueMessages string

//go:embed 007_e2ee_key_changes.sql
var e2eeKeyChanges string

//go:embed 008_plaintext_messages.sql
var plaintextMessages string

type migration struct {
	version int
	sql     string
}

func Run(ctx context.Context, pool *pgxpool.Pool) error {
	conn, err := pool.Acquire(ctx)
	if err != nil {
		return fmt.Errorf("acquire migration connection: %w", err)
	}
	defer conn.Release()

	if _, err = conn.Exec(ctx, "SELECT pg_advisory_lock($1)", advisoryLockID); err != nil {
		return fmt.Errorf("lock migrations: %w", err)
	}
	defer func() {
		_, _ = conn.Exec(context.Background(), "SELECT pg_advisory_unlock($1)", advisoryLockID)
	}()

	if _, err = conn.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS chat_schema_migrations (
			version INTEGER PRIMARY KEY,
			applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)
	`); err != nil {
		return fmt.Errorf("create migrations table: %w", err)
	}

	all := []migration{
		{version: 1, sql: initialSchema},
		{version: 2, sql: messageIdempotencyScope},
		{version: 3, sql: textUserIDs},
		{version: 4, sql: messageAttachments},
		{version: 5, sql: e2eeKeys},
		{version: 6, sql: opaqueMessages},
		{version: 7, sql: e2eeKeyChanges},
		{version: 8, sql: plaintextMessages},
	}
	for _, item := range all {
		var applied bool
		if err = conn.QueryRow(ctx,
			"SELECT EXISTS (SELECT 1 FROM chat_schema_migrations WHERE version = $1)",
			item.version,
		).Scan(&applied); err != nil {
			return fmt.Errorf("check migration version %d: %w", item.version, err)
		}
		if applied {
			continue
		}

		tx, beginErr := conn.Begin(ctx)
		if beginErr != nil {
			return fmt.Errorf("begin migration %d: %w", item.version, beginErr)
		}
		if _, err = tx.Exec(ctx, item.sql); err != nil {
			_ = tx.Rollback(context.Background())
			return fmt.Errorf("apply migration %d: %w", item.version, err)
		}
		if _, err = tx.Exec(
			ctx,
			"INSERT INTO chat_schema_migrations(version) VALUES ($1)",
			item.version,
		); err != nil {
			_ = tx.Rollback(context.Background())
			return fmt.Errorf("record migration %d: %w", item.version, err)
		}
		if err = tx.Commit(ctx); err != nil {
			return fmt.Errorf("commit migration %d: %w", item.version, err)
		}
	}
	return nil
}
