package migrations

import (
	"context"
	"embed"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

const advisoryLockID int64 = 746328194

//go:embed *.sql
var migrationFS embed.FS

type migration struct {
	version int
	sql     string
}

func mustSQL(name string) string {
	b, err := migrationFS.ReadFile(name)
	if err != nil {
		panic(fmt.Sprintf("embed migration %s: %v", name, err))
	}
	return string(b)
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
		{version: 1, sql: mustSQL("001_init.sql")},
		{version: 2, sql: mustSQL("002_message_idempotency_scope.sql")},
		{version: 3, sql: mustSQL("003_text_user_ids.sql")},
		{version: 4, sql: mustSQL("004_message_attachments.sql")},
		{version: 5, sql: mustSQL("005_e2ee_keys.sql")},
		{version: 6, sql: mustSQL("006_opaque_messages.sql")},
		{version: 7, sql: mustSQL("007_e2ee_key_changes.sql")},
		{version: 8, sql: mustSQL("008_plaintext_messages.sql")},
		{version: 9, sql: mustSQL("009_video_kind.sql")},
		{version: 10, sql: mustSQL("010_message_reactions.sql")},
		{version: 11, sql: mustSQL("011_message_replies.sql")},
		{version: 12, sql: mustSQL("012_message_hides.sql")},
		{version: 13, sql: mustSQL("013_room_settings.sql")},
		{version: 14, sql: mustSQL("014_encrypted_messages.sql")},
		{version: 15, sql: mustSQL("015_message_search.sql")},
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
