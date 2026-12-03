package postgres

import (
	"context"
	"errors"
	"os"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type migrationDatabaseFunc func(context.Context) (pgx.Tx, error)

func (f migrationDatabaseFunc) Begin(ctx context.Context) (pgx.Tx, error) {
	return f(ctx)
}

type migrationRowFunc func(...any) error

func (f migrationRowFunc) Scan(dest ...any) error { return f(dest...) }

type migrationTx struct {
	pgx.Tx
	applied    bool
	failStep   string
	failure    error
	steps      []string
	committed  bool
	rolledBack bool
}

func (tx *migrationTx) Exec(_ context.Context, sql string, args ...any) (pgconn.CommandTag, error) {
	var step string
	switch {
	case strings.Contains(sql, "pg_advisory_xact_lock"):
		step = "lock"
	case strings.Contains(sql, "CREATE TABLE IF NOT EXISTS auth_schema_migrations"):
		step = "initialize"
	case sql == createAccountsSQL || sql == accountModerationSQL || sql == secondFactorSQL:
		step = "apply"
	case strings.Contains(sql, "INSERT INTO auth_schema_migrations"):
		step = "record"
	default:
		panic("unexpected migration statement: " + sql)
	}
	tx.steps = append(tx.steps, step)
	if tx.failStep == step {
		return pgconn.CommandTag{}, tx.failure
	}
	return pgconn.NewCommandTag("OK"), nil
}

func (tx *migrationTx) QueryRow(_ context.Context, _ string, args ...any) pgx.Row {
	tx.steps = append(tx.steps, "check")
	return migrationRowFunc(func(dest ...any) error {
		if tx.failStep == "check" {
			return tx.failure
		}
		*dest[0].(*bool) = tx.applied
		return nil
	})
}

func (tx *migrationTx) Commit(context.Context) error {
	tx.steps = append(tx.steps, "commit")
	if tx.failStep == "commit" {
		return tx.failure
	}
	tx.committed = true
	return nil
}

func (tx *migrationTx) Rollback(ctx context.Context) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	tx.rolledBack = true
	return nil
}

func TestApplyMigrationsSerializesAndRecordsSchema(t *testing.T) {
	for _, applied := range []bool{false, true} {
		t.Run(map[bool]string{false: "new schema", true: "already applied"}[applied], func(t *testing.T) {
			tx := &migrationTx{applied: applied}
			database := migrationDatabaseFunc(func(context.Context) (pgx.Tx, error) { return tx, nil })
			if err := ApplyMigrations(context.Background(), database); err != nil {
				t.Fatal(err)
			}
			want := []string{"lock", "initialize", "check", "apply", "record", "check", "apply", "record", "check", "apply", "record", "commit"}
			if applied {
				want = []string{"lock", "initialize", "check", "check", "check", "commit"}
			}
			if !reflect.DeepEqual(tx.steps, want) || !tx.committed {
				t.Fatalf("migration steps = %v, committed = %v; want %v and committed", tx.steps, tx.committed, want)
			}
		})
	}
}

func TestApplyMigrationsRollsBackFailures(t *testing.T) {
	failure := errors.New("database unavailable")
	for _, step := range []string{"lock", "initialize", "check", "apply", "record", "check", "apply", "record", "commit"} {
		t.Run(step, func(t *testing.T) {
			tx := &migrationTx{failStep: step, failure: failure}
			database := migrationDatabaseFunc(func(context.Context) (pgx.Tx, error) { return tx, nil })
			if err := ApplyMigrations(context.Background(), database); !errors.Is(err, failure) {
				t.Fatalf("migration error = %v, want original cause", err)
			}
			if tx.committed || !tx.rolledBack {
				t.Fatalf("failed migration committed = %v, rolled back = %v", tx.committed, tx.rolledBack)
			}
			if got := tx.steps[len(tx.steps)-1]; got != step {
				t.Fatalf("migration continued after %s failure: %v", step, tx.steps)
			}
		})
	}
	if err := ApplyMigrations(context.Background(), migrationDatabaseFunc(func(context.Context) (pgx.Tx, error) {
		return nil, failure
	})); !errors.Is(err, failure) {
		t.Fatalf("begin error = %v, want original cause", err)
	}
}

func TestApplyMigrationsHonorsCanceledContext(t *testing.T) {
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

func TestApplyMigrationsPostgres(t *testing.T) {
	databaseURL := os.Getenv("AUTH_TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set AUTH_TEST_DATABASE_URL to run PostgreSQL migration integration tests")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	conn, err := pgx.Connect(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close(context.Background())

	for _, existing := range []bool{false, true} {
		t.Run(map[bool]string{false: "empty schema", true: "existing Prisma table"}[existing], func(t *testing.T) {
			// The outer transaction rolls back the isolated schema, rows and
			// migration records even when assertions or the migration fail.
			tx, err := conn.Begin(ctx)
			if err != nil {
				t.Fatal(err)
			}
			defer tx.Rollback(context.Background())
			schema := pgx.Identifier{"auth_migration_test_" + strings.ReplaceAll(uuid.NewString(), "-", "")}.Sanitize()
			if _, err := tx.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
				t.Fatal(err)
			}
			if _, err := tx.Exec(ctx, "SET LOCAL search_path TO "+schema); err != nil {
				t.Fatal(err)
			}
			if existing {
				// Prisma represents @unique as a unique index rather than a
				// named table constraint; either must remain usable unchanged.
				if _, err := tx.Exec(ctx, `CREATE TABLE accounts (
					id TEXT PRIMARY KEY, region TEXT NOT NULL, phone TEXT NOT NULL,
					is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
					created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
					updated_at TIMESTAMP(3) NOT NULL
				); CREATE UNIQUE INDEX accounts_phone_key ON accounts (phone)`); err != nil {
					t.Fatal(err)
				}
				if _, err := tx.Exec(ctx, `INSERT INTO accounts (id, region, phone, is_phone_verified, updated_at)
					VALUES ('legacy-nanoid-id', 'RU', '+79990000001', TRUE, CURRENT_TIMESTAMP)`); err != nil {
					t.Fatal(err)
				}
			}
			for range 2 {
				if err := ApplyMigrations(ctx, tx); err != nil {
					t.Fatalf("apply idempotent migration: %v", err)
				}
			}
			var versions int
			if err := tx.QueryRow(ctx, "SELECT COUNT(*) FROM auth_schema_migrations").Scan(&versions); err != nil || versions != 3 {
				t.Fatalf("migration records = %d, err = %v; want three", versions, err)
			}
			var verified bool
			if existing {
				if err := tx.QueryRow(ctx, "SELECT is_phone_verified FROM accounts WHERE id = 'legacy-nanoid-id'").Scan(&verified); err != nil || !verified {
					t.Fatalf("existing account changed: verified = %v, err = %v", verified, err)
				}
			}
			if _, err := tx.Exec(ctx, `INSERT INTO accounts (id, region, phone, updated_at)
				VALUES ('new-uuid-id', 'RU', '+79990000002', CURRENT_TIMESTAMP)`); err != nil {
				t.Fatalf("insert into migrated schema: %v", err)
			}
			if err := tx.QueryRow(ctx, "SELECT is_phone_verified FROM accounts WHERE id = 'new-uuid-id'").Scan(&verified); err != nil || verified {
				t.Fatalf("new account verified = %v, err = %v; want false", verified, err)
			}
			// The unique phone index is required by repository error mapping.
			duplicate, err := tx.Begin(ctx)
			if err != nil {
				t.Fatal(err)
			}
			_, err = duplicate.Exec(ctx, `INSERT INTO accounts (id, region, phone, updated_at)
				VALUES ('duplicate-phone-id', 'RU', '+79990000002', CURRENT_TIMESTAMP)`)
			_ = duplicate.Rollback(ctx)
			var pgErr *pgconn.PgError
			if !errors.As(err, &pgErr) || pgErr.Code != "23505" || pgErr.ConstraintName != "accounts_phone_key" {
				t.Fatalf("duplicate phone error = %v, want accounts_phone_key unique violation", err)
			}
		})
	}
}
