package postgres_test

import (
	"context"
	"errors"
	"fmt"
	"os"
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/infrastructure/postgres"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository"
)

func TestPostgresMigratesLegacyProfiles(t *testing.T) {
	ctx, pool := testDatabase(t)
	mustExec(t, ctx, pool, `
		CREATE TABLE users (
			id TEXT PRIMARY KEY, username TEXT, display_name TEXT, avatar TEXT, bio TEXT,
			created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP(3) NOT NULL
		);
		CREATE UNIQUE INDEX users_username_key ON users (username);
		CREATE TABLE avatars (
			id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
			key TEXT NOT NULL, url TEXT NOT NULL, created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
		);
		CREATE UNIQUE INDEX avatars_key_key ON avatars (key);
		INSERT INTO users (id, username, avatar, updated_at) VALUES
			('local', 'Local', 'https://media.example/files/avatars/local/first.png?old=1', '2026-01-05'),
			('external', 'External', 'https://external.example/first.png', '2026-01-05'),
			('duplicate', 'Duplicate', 'https://media.example/files/avatars/duplicate/first.png', '2026-01-05');
		INSERT INTO avatars (id, user_id, key, url, created_at) VALUES
			('newer', 'local', 'avatars/local/newer.png', 'https://media.example/newer.png', '2026-01-04'),
			('existing', 'duplicate', 'avatars/duplicate/first.png', 'https://media.example/files/avatars/duplicate/first.png', '2026-01-04');
	`)
	if err := postgres.CheckSchema(ctx, pool); err == nil {
		t.Fatal("unmigrated legacy schema accepted")
	}
	migrations := make(chan error, 2)
	for range cap(migrations) {
		go func() { migrations <- postgres.ApplyMigrations(ctx, pool) }()
	}
	for range cap(migrations) {
		if err := <-migrations; err != nil {
			t.Error(err)
		}
	}
	if t.Failed() {
		return
	}
	if err := postgres.CheckSchema(ctx, pool); err != nil {
		t.Fatal(err)
	}
	var versions, settings int
	err := pool.QueryRow(ctx, `SELECT (SELECT count(*) FROM users_schema_migrations), (SELECT count(*) FROM settings)`).Scan(&versions, &settings)
	if err != nil || versions != 3 || settings != 3 {
		t.Fatalf("migration count = %d, settings count = %d, err = %v", versions, settings, err)
	}
	repo := repository.New(pool)
	local, err := repo.GetUser(ctx, "local")
	if err != nil || len(local.Avatars) != 2 {
		t.Fatalf("local avatars = %+v, err = %v", local.Avatars, err)
	}
	if local.Avatars[0].Key != "avatars/local/first.png" || local.Avatars[1].ID != "newer" || !local.Avatars[0].CreatedAt.Before(local.Avatars[1].CreatedAt) {
		t.Fatalf("legacy avatar did not precede existing upload: %+v", local.Avatars)
	}
	external, err := repo.GetUser(ctx, "external")
	if err != nil || len(external.Avatars) != 1 || external.Avatars[0].Key != "" || external.Avatars[0].Url != "https://external.example/first.png" {
		t.Fatalf("external avatars = %+v, err = %v", external.Avatars, err)
	}
	duplicate, err := repo.GetUser(ctx, "duplicate")
	if err != nil || len(duplicate.Avatars) != 1 || duplicate.Avatars[0].ID != "existing" {
		t.Fatalf("duplicate avatars = %+v, err = %v", duplicate.Avatars, err)
	}
	if _, err := repo.DeleteAvatar(ctx, "external", external.Avatars[0].ID); err != nil {
		t.Fatal(err)
	}
	var queued int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM avatar_media_deletions`).Scan(&queued); err != nil || queued != 0 {
		t.Fatalf("external avatar enqueued %d jobs, err = %v", queued, err)
	}
}

func TestPostgresRepositories(t *testing.T) {
	ctx, pool := testDatabase(t)
	if err := postgres.ApplyMigrations(ctx, pool); err != nil {
		t.Fatal(err)
	}
	repo := repository.New(pool)
	for _, user := range []domain.User{
		{ID: "alpha", UserName: "a_%Zulu", DisplayName: "Team", Bio: "First bio"},
		{ID: "beta", UserName: "bob", DisplayName: "Team _%"},
		{ID: "gamma", DisplayName: "Team"},
		{ID: "delta", UserName: "delta", DisplayName: "Team"},
	} {
		created, err := repo.CreateUser(ctx, user)
		if err != nil || created.ID != user.ID || created.Settings.ChatTheme != "default" || created.Settings.CanSeePhone != domain.ALL {
			t.Fatalf("created user = %+v, err = %v", created, err)
		}
	}
	if _, err := repo.CreateUser(ctx, domain.User{ID: "alpha"}); !errors.Is(err, domain.ErrUserAlreadyExists) {
		t.Fatalf("duplicate ID: %v", err)
	}
	if _, err := repo.CreateUser(ctx, domain.User{ID: "new", UserName: "bob"}); !errors.Is(err, domain.ErrUsernameTaken) {
		t.Fatalf("duplicate username: %v", err)
	}
	for _, tt := range []struct {
		query, exclude string
		limit          int
		want           []string
	}{
		{"TEAM", "alpha", 1, []string{"beta"}},
		{"_%", "", 10, []string{"alpha", "beta"}},
		{"team", "beta", 10, []string{"alpha", "delta"}},
	} {
		users, err := repo.SearchUsers(ctx, tt.query, tt.exclude, tt.limit)
		var got []string
		for _, user := range users {
			got = append(got, user.ID)
		}
		if err != nil || !slices.Equal(got, tt.want) {
			t.Fatalf("search %q returned %v, err = %v, want %v", tt.query, got, err, tt.want)
		}
	}
	clear := ""
	updated, err := repo.UpdateUser(ctx, "alpha", domain.UserUpdate{Bio: &clear})
	if err != nil || updated.Bio != "" || updated.DisplayName != "Team" {
		t.Fatalf("updated user = %+v, err = %v", updated, err)
	}

	// Older rows without settings still read defaults and accept a partial update.
	mustExec(t, ctx, pool, `DELETE FROM settings WHERE user_id = 'alpha'`)
	defaults, err := repo.GetSettings(ctx, "alpha")
	if err != nil || defaults.Theme != "SYSTEM" || defaults.PersonalColorsName != "none" {
		t.Fatalf("missing settings defaults = %+v, err = %v", defaults, err)
	}
	theme, privacy := "dark", domain.NONE
	settings, err := repo.UpdateSettings(ctx, "alpha", domain.SettingsUpdate{Theme: &theme, CanSeePhone: &privacy})
	if err != nil || settings.Theme != theme || settings.CanSeePhone != privacy || settings.FontSize != domain.SYSTEM {
		t.Fatalf("inserted settings = %+v, err = %v", settings, err)
	}
	font := domain.SIZE_L
	settings, err = repo.UpdateSettings(ctx, "alpha", domain.SettingsUpdate{FontSize: &font})
	if err != nil || settings.Theme != theme || settings.CanSeePhone != privacy || settings.FontSize != font {
		t.Fatalf("updated settings = %+v, err = %v", settings, err)
	}
	t.Run("recovery waits for avatar write", func(t *testing.T) {
		tx, err := pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer tx.Rollback(ctx)
		if _, err := tx.Exec(ctx, `SELECT id FROM users WHERE id = 'delta' FOR UPDATE;
			INSERT INTO avatars (id, user_id, key, url) VALUES ('pending', 'delta', 'avatars/delta/pending.png', 'pending.png')`); err != nil {
			t.Fatal(err)
		}
		wait, stop := context.WithTimeout(ctx, 100*time.Millisecond)
		defer stop()
		if _, err := repo.GetUserAfterAvatarWrite(wait, "delta"); !errors.Is(err, context.DeadlineExceeded) {
			t.Fatalf("recovery read overtook the pending transaction: %v", err)
		}
		if err := tx.Commit(ctx); err != nil {
			t.Fatal(err)
		}
		user, err := repo.GetUserAfterAvatarWrite(ctx, "delta")
		if err != nil || len(user.Avatars) != 1 || user.Avatars[0].ID != "pending" {
			t.Fatalf("after commit, avatars = %+v, err = %v", user.Avatars, err)
		}
	})

	const attempts = domain.MaxAvatarsPerUser + 3
	results := make(chan error, attempts)
	for i := range attempts {
		go func() {
			key := fmt.Sprintf("avatars/alpha/%d.png", i)
			_, err := repo.AddAvatar(ctx, "alpha", key, "https://media.example/"+key)
			results <- err
		}()
	}
	var successful, full int
	for range attempts {
		switch err := <-results; {
		case err == nil:
			successful++
		case errors.Is(err, domain.ErrAvatarLimitReached):
			full++
		default:
			t.Errorf("add avatar error = %v", err)
		}
	}
	user, err := repo.GetUser(ctx, "alpha")
	if err != nil || len(user.Avatars) != domain.MaxAvatarsPerUser || successful != domain.MaxAvatarsPerUser || full != 3 {
		t.Fatalf("avatar count = %d, successful = %d, limit reached = %d, err = %v", len(user.Avatars), successful, full, err)
	}
	for i := 1; i < len(user.Avatars); i++ {
		if !user.Avatars[i-1].CreatedAt.Before(user.Avatars[i].CreatedAt) {
			t.Fatalf("avatar timestamps are not in upload order: %+v", user.Avatars)
		}
	}
	avatar := user.Avatars[0]
	if _, err := repo.DeleteAvatar(ctx, "beta", avatar.ID); !errors.Is(err, domain.ErrAvatarNotFound) {
		t.Fatalf("foreign avatar delete error = %v", err)
	}
	user, err = repo.DeleteAvatar(ctx, "alpha", avatar.ID)
	if err != nil || len(user.Avatars) != domain.MaxAvatarsPerUser-1 {
		t.Fatalf("avatar deletion returned %d avatars, err = %v", len(user.Avatars), err)
	}
	if _, err := repo.DeleteAvatar(ctx, "alpha", avatar.ID); !errors.Is(err, domain.ErrAvatarNotFound) {
		t.Fatalf("already deleted avatar error = %v", err)
	}
	deleteFilesErr := errors.New("media unavailable")
	processed, err := repo.ProcessMediaDeletion(ctx, func(_ context.Context, userID, key string) error {
		if userID != "alpha" || key != avatar.Key {
			t.Errorf("media deletion job = (%q, %q), want alpha/%q", userID, key, avatar.Key)
		}
		return deleteFilesErr
	})
	if !processed || !errors.Is(err, deleteFilesErr) {
		t.Fatalf("failed job returned processed = %v, err = %v", processed, err)
	}
	var delayed bool
	err = pool.QueryRow(ctx, `SELECT available_at > statement_timestamp() FROM avatar_media_deletions WHERE key = $1`, avatar.Key).Scan(&delayed)
	if err != nil || !delayed {
		t.Fatalf("failed job delayed = %v, err = %v", delayed, err)
	}
	if err := repo.DeleteUser(ctx, "alpha"); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.GetUser(ctx, "alpha"); !errors.Is(err, domain.ErrUserNotFound) {
		t.Fatalf("deleted profile remained readable: %v", err)
	}
	var related int
	err = pool.QueryRow(ctx, `SELECT (SELECT count(*) FROM avatars WHERE user_id = 'alpha') +
		(SELECT count(*) FROM settings WHERE user_id = 'alpha')`).Scan(&related)
	if err != nil || related != 0 {
		t.Fatalf("saved %d rows after profile deletion, err = %v", related, err)
	}
	remaining := make(map[string]bool)
	for _, queued := range user.Avatars {
		remaining[queued.Key] = true
	}
	for range len(user.Avatars) {
		processed, err = repo.ProcessMediaDeletion(ctx, func(_ context.Context, userID, key string) error {
			if userID != "alpha" || !remaining[key] {
				t.Errorf("unexpected media deletion job = (%q, %q)", userID, key)
			}
			delete(remaining, key)
			return nil
		})
		if !processed || err != nil {
			t.Fatalf("due job returned processed = %v, err = %v", processed, err)
		}
	}
	mustExec(t, ctx, pool, `UPDATE avatar_media_deletions SET available_at = statement_timestamp()`)
	processed, err = repo.ProcessMediaDeletion(ctx, func(_ context.Context, userID, key string) error {
		if userID != "alpha" || key != avatar.Key {
			t.Errorf("retried job = (%q, %q), want alpha/%q", userID, key, avatar.Key)
		}
		return nil
	})
	if !processed || err != nil {
		t.Fatalf("retried job returned processed = %v, err = %v", processed, err)
	}
	var queued int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM avatar_media_deletions`).Scan(&queued); err != nil || queued != 0 {
		t.Fatalf("processed jobs left %d queued rows, err = %v", queued, err)
	}
}

func testDatabase(t *testing.T) (context.Context, *pgxpool.Pool) {
	t.Helper()
	dsn := os.Getenv("USERS_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set USERS_TEST_DATABASE_URL to run PostgreSQL integration tests")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	t.Cleanup(cancel)
	config, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal("invalid USERS_TEST_DATABASE_URL")
	}
	admin, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(admin.Close)
	schema := pgx.Identifier{"users_test_" + uuid.NewString()}.Sanitize()
	mustExec(t, ctx, admin, "CREATE SCHEMA "+schema)
	t.Cleanup(func() {
		cleanup, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		mustExec(t, cleanup, admin, "DROP SCHEMA "+schema+" CASCADE")
	})
	isolated := config.Copy()
	isolated.ConnConfig.RuntimeParams["search_path"] = schema
	pool, err := pgxpool.NewWithConfig(ctx, isolated)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	return ctx, pool
}

func mustExec(t *testing.T, ctx context.Context, pool *pgxpool.Pool, sql string) {
	t.Helper()
	if _, err := pool.Exec(ctx, sql); err != nil {
		t.Fatal(err)
	}
}
