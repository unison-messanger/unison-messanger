package postgres

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	layoutv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/layout/v1"
	"github.com/unison-messanger/unison-messanger/backend/layout-constructor/internal/layout"
	"google.golang.org/protobuf/proto"
)

// Every integration test runs in a unique schema inside a rollback-only outer
// transaction. A configured database may contain application data: these tests
// never drop, truncate or update its existing schemas.
func integrationDatabase(t *testing.T) (context.Context, pgx.Tx, string) {
	t.Helper()
	dsn := os.Getenv("LAYOUT_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set LAYOUT_TEST_DATABASE_URL to run PostgreSQL integration tests")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	t.Cleanup(cancel)
	pool, err := Connect(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cleanupCtx, cleanupCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cleanupCancel()
		_ = tx.Rollback(cleanupCtx)
	})
	var token [12]byte
	if _, err := rand.Read(token[:]); err != nil {
		t.Fatal(err)
	}
	return ctx, tx, "layout_test_" + hex.EncodeToString(token[:])
}

func TestMigrationsPostgres(t *testing.T) {
	ctx, tx, schema := integrationDatabase(t)
	for range 2 {
		if err := applyMigrations(ctx, tx, schema); err != nil {
			t.Fatalf("apply idempotent migrations: %v", err)
		}
	}
	if err := checkSchema(ctx, tx, schema); err != nil {
		t.Fatalf("check migrated schema: %v", err)
	}
	var versions int
	if err := tx.QueryRow(ctx, "SELECT COUNT(*) FROM "+pgx.Identifier{schema, "schema_migrations"}.Sanitize()).Scan(&versions); err != nil || versions != 1 {
		t.Fatalf("migration records = %d, %v; want one", versions, err)
	}
	table := pgx.Identifier{schema, "layout_documents"}.Sanitize()
	for _, columns := range []struct {
		name, screen, locale, revision, content string
		version                                 int
	}{
		{"screen", "unknown", "ru", "v1", `{}`, 1},
		{"version", "auth", "ru", "v1", `{}`, 0},
		{"locale", "auth", "de", "v1", `{}`, 1},
		{"revision", "auth", "ru", "bad revision", `{}`, 1},
		{"non-object content", "auth", "ru", "v1", `[]`, 1},
	} {
		t.Run("reject invalid "+columns.name, func(t *testing.T) {
			subtx, err := tx.Begin(ctx)
			if err != nil {
				t.Fatal(err)
			}
			defer subtx.Rollback(ctx)
			_, err = subtx.Exec(ctx, "INSERT INTO "+table+" (screen,schema_version,locale,revision,content) VALUES ($1,$2,$3,$4,$5::jsonb)",
				columns.screen, columns.version, columns.locale, columns.revision, columns.content)
			var pgErr *pgconn.PgError
			if !errors.As(err, &pgErr) || pgErr.Code != "23514" {
				t.Fatalf("invalid metadata error = %v, want check violation", err)
			}
		})
	}
}

func TestRepositoryPostgres(t *testing.T) {
	ctx, tx, schema := integrationDatabase(t)
	if err := applyMigrations(ctx, tx, schema); err != nil {
		t.Fatal(err)
	}
	repository := newRepository(tx, schema)
	table := pgx.Identifier{schema, "layout_documents"}.Sanitize()
	for _, locale := range []string{"ru", "en"} {
		for name, screen := range map[string]layoutv1.Screen{"auth": layoutv1.Screen_SCREEN_AUTH, "home": layoutv1.Screen_SCREEN_HOME} {
			t.Run(locale+"/"+name, func(t *testing.T) {
				original := fixture(t, locale, name)
				if err := repository.Upsert(ctx, original); err != nil {
					t.Fatalf("publish: %v", err)
				}
				found, err := repository.Find(ctx, screen, 1, locale)
				if err != nil || !proto.Equal(found, original) {
					t.Fatalf("persisted layout = %v, %v; want %v", found, err, original)
				}
				var containsEnvelope bool
				if err := tx.QueryRow(ctx, "SELECT content ?| array['schemaVersion','revision','locale','auth','home'] FROM "+table+
					" WHERE screen=$1 AND schema_version=1 AND locale=$2", name, locale).Scan(&containsEnvelope); err != nil || containsEnvelope {
					t.Fatalf("database payload duplicates envelope = %v, %v", containsEnvelope, err)
				}
			})
		}
	}
	missing, err := repository.Find(ctx, layoutv1.Screen_SCREEN_HOME, 99, "ru")
	if missing != nil || !errors.Is(err, layout.ErrNotFound) {
		t.Fatalf("missing layout = %v, %v; want nil, ErrNotFound", missing, err)
	}

	original := fixture(t, "en", "home")
	var createdBefore, updatedBefore time.Time
	if err := tx.QueryRow(ctx, "SELECT created_at, updated_at FROM "+table+" WHERE screen='home' AND schema_version=1 AND locale='en'").Scan(&createdBefore, &updatedBefore); err != nil {
		t.Fatal(err)
	}
	if err := repository.Upsert(ctx, original); err != nil {
		t.Fatalf("repeat same content/revision: %v", err)
	}
	var updatedRepeat time.Time
	if err := tx.QueryRow(ctx, "SELECT updated_at FROM "+table+" WHERE screen='home' AND schema_version=1 AND locale='en'").Scan(&updatedRepeat); err != nil || !updatedRepeat.Equal(updatedBefore) {
		t.Fatalf("idempotent publication changed timestamp: %v, %v", updatedRepeat, err)
	}
	changed := proto.Clone(original).(*layoutv1.GetLayoutResponse)
	changed.GetHome().BottomNavigation.Items[0].Label.Value = "Changed label"
	if err := repository.Upsert(ctx, changed); !errors.Is(err, ErrRevisionConflict) {
		t.Fatalf("same revision changed content = %v, want ErrRevisionConflict", err)
	}
	if created, err := repository.CreateIfAbsent(ctx, changed); err != nil || created {
		t.Fatalf("seed existing layout = %v, %v; want false, nil", created, err)
	}
	unchanged, err := repository.Find(ctx, layoutv1.Screen_SCREEN_HOME, 1, "en")
	if err != nil || !proto.Equal(unchanged, original) {
		t.Fatalf("rejected publication/seed changed persisted content: %v, %v", unchanged, err)
	}
	changed.Revision = "home-en-2"
	if err := repository.Upsert(ctx, changed); err != nil {
		t.Fatalf("new revision: %v", err)
	}
	var createdAfter, updatedAfter time.Time
	if err := tx.QueryRow(ctx, "SELECT created_at, updated_at FROM "+table+" WHERE screen='home' AND schema_version=1 AND locale='en'").Scan(&createdAfter, &updatedAfter); err != nil ||
		!createdAfter.Equal(createdBefore) || !updatedAfter.After(updatedBefore) {
		t.Fatalf("publication timestamps = %v/%v, %v; want original created_at and later updated_at", createdAfter, updatedAfter, err)
	}
	found, err := repository.Find(ctx, layoutv1.Screen_SCREEN_HOME, 1, "en")
	if err != nil || !proto.Equal(found, changed) {
		t.Fatalf("new revision was not persisted: %v, %v", found, err)
	}
	if _, err := tx.Exec(ctx, "DELETE FROM "+table+" WHERE screen='home' AND schema_version=1 AND locale='ru'"); err != nil {
		t.Fatal(err)
	}
	if created, err := repository.CreateIfAbsent(ctx, fixture(t, "ru", "home")); err != nil || !created {
		t.Fatalf("seed missing layout = %v, %v; want true, nil", created, err)
	}
	if _, err := tx.Exec(ctx, "UPDATE "+table+` SET content='{"unknownDraftField":"unpublished content"}'::jsonb WHERE screen='home' AND locale='ru'`); err != nil {
		t.Fatal(err)
	}
	if response, err := repository.Find(ctx, layoutv1.Screen_SCREEN_HOME, 1, "ru"); response != nil || !errors.Is(err, layout.ErrInvalidContent) {
		t.Fatalf("malformed stored layout = %v, %v; want nil, ErrInvalidContent", response, err)
	}
}
