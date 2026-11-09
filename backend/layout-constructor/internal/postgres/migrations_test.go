package postgres

import (
	"context"
	"errors"
	"testing"

	"github.com/jackc/pgx/v5"
)

type migrationDatabaseFunc func(context.Context) (pgx.Tx, error)

func (f migrationDatabaseFunc) Begin(ctx context.Context) (pgx.Tx, error) { return f(ctx) }

func TestMigrationsHonorCancellationBeforeStarting(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	database := migrationDatabaseFunc(func(context.Context) (pgx.Tx, error) {
		t.Fatal("migration began after cancellation")
		return nil, nil
	})
	if err := ApplyMigrations(ctx, database); !errors.Is(err, context.Canceled) {
		t.Fatalf("migration error = %v, want context.Canceled", err)
	}
}

func TestCheckSchemaRejectsMissingMigration(t *testing.T) {
	calls := 0
	database := repositoryDatabase{query: func(context.Context, string, ...any) pgx.Row {
		calls++
		return rowFunc(func(dest ...any) error {
			*dest[0].(*bool) = false
			return nil
		})
	}}
	if err := CheckSchema(context.Background(), database); err == nil {
		t.Fatal("CheckSchema accepted a database without the required migration")
	}
	if calls != 1 {
		t.Fatalf("CheckSchema made %d queries after finding no migration, want 1", calls)
	}
}
