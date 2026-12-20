package postgres

import (
	"context"
	"errors"
	"os"
	"reflect"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/auth"
)

func TestAccountRepositoryPostgres(t *testing.T) {
	databaseURL := os.Getenv("AUTH_TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set AUTH_TEST_DATABASE_URL to run PostgreSQL integration tests")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	conn, err := pgx.Connect(ctx, databaseURL)
	if err != nil {
		t.Fatalf("connect PostgreSQL: %v", err)
	}
	t.Cleanup(func() {
		closeCtx, closeCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer closeCancel()
		if err := conn.Close(closeCtx); err != nil {
			t.Errorf("close PostgreSQL: %v", err)
		}
	})

	// PostgreSQL resolves this connection-local table ahead of any permanent
	// accounts table. Closing the dedicated connection removes it automatically.
	_, err = conn.Exec(ctx, `CREATE TEMP TABLE accounts (
		id TEXT PRIMARY KEY,
		region TEXT NOT NULL,
		phone TEXT NOT NULL CONSTRAINT accounts_phone_key UNIQUE,
		is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
		blocked_at TIMESTAMPTZ,
		created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at TIMESTAMP(3) NOT NULL
	)`)
	if err != nil {
		t.Fatalf("create temporary accounts table: %v", err)
	}

	repository := NewAccountRepository(conn)
	service := auth.New(repository, auth.Dependencies{})
	beforeCreate := time.Now().UTC().Truncate(time.Millisecond)
	created, err := service.CreateAccount(ctx, auth.CreateAccountInput{
		Region: " RU ",
		Phone:  " +79990000001 ",
	})
	if err != nil {
		t.Fatalf("create account: %v", err)
	}
	id, err := uuid.Parse(created.ID)
	if err != nil || id.Version() != 4 || id.Variant() != uuid.RFC4122 || id.String() != created.ID {
		t.Fatalf("invalid UUID v4 account ID: %q", created.ID)
	}
	if created.Region != "RU" || created.Phone != "+79990000001" ||
		created.IsPhoneVerified || created.CreatedAt.Before(beforeCreate) ||
		created.CreatedAt.After(time.Now().UTC().Add(time.Millisecond)) || !created.UpdatedAt.Equal(created.CreatedAt) {
		t.Fatalf("unexpected account created through service: %#v", created)
	}

	var stored domain.Account
	err = conn.QueryRow(ctx, `SELECT id, region, phone, is_phone_verified, created_at, updated_at
		FROM accounts WHERE id = $1`, created.ID).Scan(
		&stored.ID, &stored.Region, &stored.Phone, &stored.IsPhoneVerified, &stored.CreatedAt, &stored.UpdatedAt,
	)
	if err != nil {
		t.Fatalf("read persisted account: %v", err)
	}
	if stored.ID != created.ID || stored.Region != created.Region || stored.Phone != created.Phone ||
		stored.IsPhoneVerified != created.IsPhoneVerified || !stored.CreatedAt.Equal(created.CreatedAt) ||
		!stored.UpdatedAt.Equal(created.UpdatedAt) {
		t.Fatalf("stored account = %#v, service returned %#v", stored, created)
	}

	t.Run("duplicate phone", func(t *testing.T) {
		_, err := service.CreateAccount(ctx, auth.CreateAccountInput{Region: "RU", Phone: created.Phone})
		if !errors.Is(err, domain.ErrAccountAlreadyExists) {
			t.Fatalf("duplicate phone error = %v, want ErrAccountAlreadyExists", err)
		}
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != "23505" || pgErr.ConstraintName != "accounts_phone_key" {
			t.Fatalf("duplicate phone did not preserve PostgreSQL error: %v", err)
		}
	})

	t.Run("duplicate id", func(t *testing.T) {
		duplicate := *created
		duplicate.Phone = "+79990000002"
		_, err := repository.Create(ctx, duplicate)
		if errors.Is(err, domain.ErrAccountAlreadyExists) {
			t.Fatalf("duplicate id incorrectly mapped to phone conflict: %v", err)
		}
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != "23505" || pgErr.ConstraintName != "accounts_pkey" {
			t.Fatalf("duplicate id error = %v, want PostgreSQL primary-key violation", err)
		}
	})

	t.Run("find by phone", func(t *testing.T) {
		found, err := repository.FindByPhone(ctx, created.Phone)
		if err != nil {
			t.Fatalf("find account: %v", err)
		}
		if !reflect.DeepEqual(found, created) {
			t.Fatalf("found account = %#v, want %#v", found, created)
		}
	})

	t.Run("verify phone", func(t *testing.T) {
		// Make the timestamp difference deterministic without sleeping.
		if _, err := conn.Exec(ctx, `UPDATE accounts SET updated_at = updated_at - INTERVAL '1 second' WHERE phone = $1`, created.Phone); err != nil {
			t.Fatalf("set previous update timestamp: %v", err)
		}
		before, err := repository.FindByPhone(ctx, created.Phone)
		if err != nil {
			t.Fatal(err)
		}
		verified, err := repository.VerifyPhone(ctx, created.Phone)
		if err != nil {
			t.Fatalf("verify phone: %v", err)
		}
		if !verified.IsPhoneVerified || verified.ID != created.ID || verified.Region != created.Region ||
			verified.Phone != created.Phone || !verified.CreatedAt.Equal(created.CreatedAt) ||
			!verified.UpdatedAt.After(before.UpdatedAt) {
			t.Fatalf("unexpected verified account: %#v", verified)
		}
		stored, err := repository.FindByPhone(ctx, created.Phone)
		if err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(stored, verified) {
			t.Fatalf("persisted account = %#v, want %#v", stored, verified)
		}
	})

	t.Run("blocked account", func(t *testing.T) {
		if _, err := conn.Exec(ctx, "UPDATE accounts SET blocked_at = NOW() WHERE id = $1", created.ID); err != nil {
			t.Fatal(err)
		}
		for _, operation := range []func(context.Context, string) (*domain.Account, error){repository.FindByPhone, repository.VerifyPhone} {
			if account, err := operation(ctx, created.Phone); account != nil || !errors.Is(err, domain.ErrAccountNotFound) {
				t.Fatalf("blocked account = %#v, %v; want nil, ErrAccountNotFound", account, err)
			}
		}
	})

	t.Run("missing phone", func(t *testing.T) {
		for _, operation := range []func(context.Context, string) (*domain.Account, error){repository.FindByPhone, repository.VerifyPhone} {
			account, err := operation(ctx, "+79990000099")
			if account != nil || !errors.Is(err, domain.ErrAccountNotFound) || !errors.Is(err, pgx.ErrNoRows) {
				t.Fatalf("missing phone = %#v, %v; want nil, ErrAccountNotFound and pgx.ErrNoRows", account, err)
			}
		}
	})
}
