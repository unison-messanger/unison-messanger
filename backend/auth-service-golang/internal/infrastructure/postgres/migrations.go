package postgres

import (
	"context"
	_ "embed"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

//go:embed migrations/0001_create_accounts.sql
var createAccountsSQL string

//go:embed migrations/0002_account_moderation.sql
var accountModerationSQL string

//go:embed migrations/0003_second_factor.sql
var secondFactorSQL string

// MigrationDatabase is implemented by both pgxpool.Pool and pgx.Conn.
type MigrationDatabase interface {
	Begin(context.Context) (pgx.Tx, error)
}

// ApplyMigrations explicitly applies the bundled forward-only schema migrations.
// A transaction-scoped advisory lock serializes concurrent migration commands.
// It is deliberately separate from Connect: starting the service never changes
// the schema, and an existing Prisma accounts table is adopted without changes.
func ApplyMigrations(ctx context.Context, database MigrationDatabase) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	tx, err := database.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin auth schema migration: %w", err)
	}
	defer func() {
		cleanupCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		_ = tx.Rollback(cleanupCtx)
	}()

	// A stable, service-specific key protects the version table and accounts DDL
	// together, including the first migration on an empty database.
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock($1)`, int64(0x756e69736f6e6175)); err != nil {
		return fmt.Errorf("lock auth schema migrations: %w", err)
	}
	if _, err := tx.Exec(ctx, `CREATE TABLE IF NOT EXISTS auth_schema_migrations (
		version BIGINT PRIMARY KEY,
		name TEXT NOT NULL,
		applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
	)`); err != nil {
		return fmt.Errorf("initialize auth schema migrations: %w", err)
	}

	for _, migration := range []struct {
		version int64
		name    string
		sql     string
	}{
		{1, "0001_create_accounts", createAccountsSQL},
		{2, "0002_account_moderation", accountModerationSQL},
		{3, "0003_second_factor", secondFactorSQL},
	} {
		var applied bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (
			SELECT 1 FROM auth_schema_migrations WHERE version = $1
		)`, migration.version).Scan(&applied); err != nil {
			return fmt.Errorf("check auth schema migration %s: %w", migration.name, err)
		}
		if applied {
			continue
		}
		if _, err := tx.Exec(ctx, migration.sql); err != nil {
			return fmt.Errorf("apply auth schema migration %s: %w", migration.name, err)
		}
		if _, err := tx.Exec(ctx, `INSERT INTO auth_schema_migrations (version, name) VALUES ($1, $2)`, migration.version, migration.name); err != nil {
			return fmt.Errorf("record auth schema migration %s: %w", migration.name, err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit auth schema migrations: %w", err)
	}
	return nil
}
