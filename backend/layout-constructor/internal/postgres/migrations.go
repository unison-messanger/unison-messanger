package postgres

import (
	"context"
	_ "embed"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
)

const defaultSchema = "layout_constructor"

//go:embed migrations/0001_create_layout_documents.sql
var createLayoutDocumentsSQL string

// MigrationDatabase is implemented by pgxpool.Pool, pgx.Conn and pgx.Tx.
type MigrationDatabase interface {
	Begin(context.Context) (pgx.Tx, error)
}

// ApplyMigrations applies forward-only migrations explicitly. Starting the
// service never mutates its schema. The advisory lock serializes migration
// commands, including their first run on an empty database.
func ApplyMigrations(ctx context.Context, database MigrationDatabase) error {
	return applyMigrations(ctx, database, defaultSchema)
}

// CheckSchema verifies that the explicit migration command has completed and
// that the service account can read the layout table. It performs no writes.
func CheckSchema(ctx context.Context, database Database) error {
	return checkSchema(ctx, database, defaultSchema)
}

func checkSchema(ctx context.Context, database Database, schema string) error {
	var applied bool
	versionTable := pgx.Identifier{schema, "schema_migrations"}.Sanitize()
	if err := database.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM "+versionTable+" WHERE version = 1)").Scan(&applied); err != nil {
		return fmt.Errorf("check layout schema; run migrations before starting the service: %w", err)
	}
	if !applied {
		return fmt.Errorf("layout schema migration 1 has not been applied; run migrations before starting the service")
	}
	var readable bool
	table := pgx.Identifier{schema, "layout_documents"}.Sanitize()
	if err := database.QueryRow(ctx, "SELECT NOT EXISTS (SELECT 1 FROM "+table+" LIMIT 0)").Scan(&readable); err != nil {
		return fmt.Errorf("check layout table access: %w", err)
	}
	return nil
}

// A private schema parameter lets integration tests isolate all DDL and data in
// a temporary transaction without modifying a configured database's tables.
func applyMigrations(ctx context.Context, database MigrationDatabase, schema string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	tx, err := database.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin layout schema migration: %w", err)
	}
	defer func() {
		cleanupCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		_ = tx.Rollback(cleanupCtx)
	}()

	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock($1)`, int64(0x756e69736c61796f)); err != nil {
		return fmt.Errorf("lock layout schema migrations: %w", err)
	}
	quotedSchema := pgx.Identifier{schema}.Sanitize()
	if _, err := tx.Exec(ctx, "CREATE SCHEMA IF NOT EXISTS "+quotedSchema); err != nil {
		return fmt.Errorf("initialize layout schema: %w", err)
	}
	versionTable := pgx.Identifier{schema, "schema_migrations"}.Sanitize()
	if _, err := tx.Exec(ctx, "CREATE TABLE IF NOT EXISTS "+versionTable+` (
		version BIGINT PRIMARY KEY,
		name TEXT NOT NULL,
		applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
	)`); err != nil {
		return fmt.Errorf("initialize layout schema migrations: %w", err)
	}
	for _, migration := range []struct {
		version int64
		name    string
		sql     string
	}{{1, "0001_create_layout_documents", createLayoutDocumentsSQL}} {
		var applied bool
		if err := tx.QueryRow(ctx, "SELECT EXISTS (SELECT 1 FROM "+versionTable+" WHERE version = $1)", migration.version).Scan(&applied); err != nil {
			return fmt.Errorf("check layout schema migration %s: %w", migration.name, err)
		}
		if applied {
			continue
		}
		if _, err := tx.Exec(ctx, strings.ReplaceAll(migration.sql, "{{schema}}", quotedSchema)); err != nil {
			return fmt.Errorf("apply layout schema migration %s: %w", migration.name, err)
		}
		if _, err := tx.Exec(ctx, "INSERT INTO "+versionTable+" (version, name) VALUES ($1, $2)", migration.version, migration.name); err != nil {
			return fmt.Errorf("record layout schema migration %s: %w", migration.name, err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit layout schema migrations: %w", err)
	}
	return nil
}
