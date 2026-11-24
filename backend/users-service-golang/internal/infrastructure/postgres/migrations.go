package postgres

import (
	"context"
	_ "embed"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed migrations/0001_create_users_schema.sql
var createUsersSchemaSQL string

//go:embed migrations/0002_adopt_legacy_profiles.sql
var adoptLegacyProfilesSQL string

//go:embed migrations/0003_create_media_deletions.sql
var createMediaDeletionsSQL string

var migrations = []struct {
	version int64
	name    string
	sql     string
}{
	{1, "0001_create_users_schema", createUsersSchemaSQL},
	{2, "0002_adopt_legacy_profiles", adoptLegacyProfilesSQL},
	{3, "0003_create_media_deletions", createMediaDeletionsSQL},
}

// MigrationDatabase is implemented by pgxpool.Pool, pgx.Conn and pgx.Tx.
type MigrationDatabase interface {
	Begin(context.Context) (pgx.Tx, error)
}

// ApplyMigrations applies and records pending migrations in one transaction.
func ApplyMigrations(ctx context.Context, database MigrationDatabase) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	tx, err := database.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin users schema migrations: %w", err)
	}
	defer func() {
		cleanup, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		_ = tx.Rollback(cleanup)
	}()

	// Serialize migration commands, including their first run on a new database.
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock($1)`, int64(0x756e69736f6e7573)); err != nil {
		return fmt.Errorf("lock users schema migrations: %w", err)
	}
	if _, err := tx.Exec(ctx, `CREATE TABLE IF NOT EXISTS users_schema_migrations (
		version BIGINT PRIMARY KEY,
		name TEXT NOT NULL,
		applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
	)`); err != nil {
		return fmt.Errorf("initialize users schema migrations: %w", err)
	}
	for _, migration := range migrations {
		applied, err := isApplied(ctx, tx, migration.version)
		if err != nil {
			return fmt.Errorf("check users schema migration %s: %w", migration.name, err)
		}
		if applied {
			continue
		}
		if _, err := tx.Exec(ctx, migration.sql); err != nil {
			return fmt.Errorf("apply users schema migration %s: %w", migration.name, err)
		}
		if _, err := tx.Exec(ctx, `INSERT INTO users_schema_migrations (version, name) VALUES ($1, $2)`, migration.version, migration.name); err != nil {
			return fmt.Errorf("record users schema migration %s: %w", migration.name, err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit users schema migrations: %w", err)
	}
	return nil
}

// CheckSchema verifies that migrations have completed without modifying the database.
func CheckSchema(ctx context.Context, database *pgxpool.Pool) error {
	latest := migrations[len(migrations)-1]
	applied, err := isApplied(ctx, database, latest.version)
	if err != nil {
		return fmt.Errorf("check users schema (run make migrate before starting the service): %w", err)
	}
	if !applied {
		return fmt.Errorf("users schema migration %s is pending (run make migrate)", latest.name)
	}
	return nil
}

func isApplied(ctx context.Context, db interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, version int64) (bool, error) {
	var applied bool
	err := db.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM users_schema_migrations WHERE version = $1)`, version).Scan(&applied)
	return applied, err
}
