package postgres

import (
	"context"
	_ "embed"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

//go:embed migrations/0001_create_catalogs.sql
var createCatalogsSQL string

type transactor interface {
	Begin(context.Context) (pgx.Tx, error)
}

func ApplyMigrations(ctx context.Context, db transactor) error {
	return transaction(ctx, db, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock($1)`, int64(0x756e6974616e6b72)); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `
			CREATE SCHEMA IF NOT EXISTS tanker;
			CREATE TABLE IF NOT EXISTS tanker.schema_migrations (
				version INTEGER PRIMARY KEY,
				applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
			)`); err != nil {
			return err
		}
		var applied bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM tanker.schema_migrations WHERE version = 1)`).Scan(&applied); err != nil || applied {
			return err
		}
		if _, err := tx.Exec(ctx, createCatalogsSQL); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, `INSERT INTO tanker.schema_migrations (version) VALUES (1)`)
		return err
	})
}

func transaction(ctx context.Context, db transactor, execute func(pgx.Tx) error) error {
	tx, err := db.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin transaction: %w", err)
	}
	defer func() {
		cleanup, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		_ = tx.Rollback(cleanup)
	}()
	if err := execute(tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
