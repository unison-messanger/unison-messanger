package postgres

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
)

type queryRowFunc func(context.Context, string, ...any) pgx.Row

func (f queryRowFunc) QueryRow(ctx context.Context, query string, args ...any) pgx.Row {
	return f(ctx, query, args...)
}

type rowFunc func(...any) error

func (f rowFunc) Scan(dest ...any) error {
	return f(dest...)
}

func TestAccountRepositoryCreate(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	account := domain.Account{
		ID:              "account-id",
		Region:          "RU",
		Phone:           "+79990000001",
		IsPhoneVerified: false,
		CreatedAt:       time.Date(2026, 10, 20, 12, 0, 0, 123456789, time.UTC),
		UpdatedAt:       time.Date(2026, 10, 20, 12, 0, 1, 123456789, time.UTC),
	}
	// PostgreSQL can round timestamps to the column's precision. Return the
	// persisted values instead of reconstructing the result from the input.
	persisted := account
	persisted.CreatedAt = persisted.CreatedAt.Truncate(time.Millisecond)
	persisted.UpdatedAt = persisted.UpdatedAt.Truncate(time.Millisecond)
	db := queryRowFunc(func(gotCtx context.Context, _ string, args ...any) pgx.Row {
		if gotCtx != ctx {
			t.Fatal("query received a different context")
		}
		wantArgs := []any{account.ID, account.Region, account.Phone, account.IsPhoneVerified, account.CreatedAt, account.UpdatedAt}
		if !reflect.DeepEqual(args, wantArgs) {
			t.Fatalf("query arguments = %#v, want %#v", args, wantArgs)
		}
		return rowFunc(func(dest ...any) error {
			if len(dest) != 6 {
				t.Fatalf("scan destinations = %d, want 6", len(dest))
			}
			*dest[0].(*string) = persisted.ID
			*dest[1].(*string) = persisted.Region
			*dest[2].(*string) = persisted.Phone
			*dest[3].(*bool) = persisted.IsPhoneVerified
			*dest[4].(*time.Time) = persisted.CreatedAt
			*dest[5].(*time.Time) = persisted.UpdatedAt
			return nil
		})
	})

	got, err := NewAccountRepository(db).Create(ctx, account)
	if err != nil {
		t.Fatalf("Create() error = %v", err)
	}
	if !reflect.DeepEqual(got, &persisted) {
		t.Fatalf("Create() = %#v, want %#v", got, &persisted)
	}
}

func TestAccountRepositoryCreateErrors(t *testing.T) {
	phoneConflict := &pgconn.PgError{Code: "23505", ConstraintName: "accounts_phone_key"}
	for _, tt := range []struct {
		name         string
		err          error
		wantConflict bool
	}{
		{name: "query failure", err: errors.New("database unavailable")},
		{name: "canceled", err: context.Canceled},
		{name: "deadline", err: context.DeadlineExceeded},
		{name: "phone conflict", err: phoneConflict, wantConflict: true},
		{name: "wrapped phone conflict", err: fmt.Errorf("query failed: %w", phoneConflict), wantConflict: true},
		{name: "duplicate id", err: &pgconn.PgError{Code: "23505", ConstraintName: "accounts_pkey"}},
		{name: "other unique constraint", err: &pgconn.PgError{Code: "23505", ConstraintName: "another_key"}},
		{name: "other postgres error", err: &pgconn.PgError{Code: "23503", ConstraintName: "accounts_phone_key"}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			db := queryRowFunc(func(context.Context, string, ...any) pgx.Row {
				return rowFunc(func(...any) error { return tt.err })
			})
			account, err := NewAccountRepository(db).Create(context.Background(), domain.Account{})
			if account != nil {
				t.Fatalf("Create() returned account on failure: %#v", account)
			}
			if !errors.Is(err, tt.err) {
				t.Fatalf("Create() error = %v, want preserved cause %v", err, tt.err)
			}
			if got := errors.Is(err, domain.ErrAccountAlreadyExists); got != tt.wantConflict {
				t.Fatalf("Create() conflict = %t, want %t: %v", got, tt.wantConflict, err)
			}
			var wantPGErr *pgconn.PgError
			if errors.As(tt.err, &wantPGErr) {
				var gotPGErr *pgconn.PgError
				if !errors.As(err, &gotPGErr) || gotPGErr != wantPGErr {
					t.Fatalf("Create() did not preserve PostgreSQL error: %v", err)
				}
			}
		})
	}
}

func TestAccountRepositoryReadAndVerifyPhone(t *testing.T) {
	for _, method := range []string{"FindByPhone", "VerifyPhone"} {
		t.Run(method, func(t *testing.T) {
			ctx, cancel := context.WithCancel(context.Background())
			defer cancel()
			persisted := domain.Account{
				ID: "account-id", Region: "RU", Phone: "+79990000001",
				IsPhoneVerified: method == "VerifyPhone",
				CreatedAt:       time.Date(2026, 10, 20, 12, 0, 0, 0, time.UTC),
				UpdatedAt:       time.Date(2026, 10, 20, 12, 0, 1, 0, time.UTC),
			}
			db := queryRowFunc(func(gotCtx context.Context, _ string, args ...any) pgx.Row {
				if gotCtx != ctx {
					t.Fatal("query received a different context")
				}
				if !reflect.DeepEqual(args, []any{persisted.Phone}) {
					t.Fatalf("query arguments = %#v, want phone only", args)
				}
				return rowFunc(func(dest ...any) error {
					if len(dest) != 6 {
						t.Fatalf("scan destinations = %d, want 6", len(dest))
					}
					*dest[0].(*string) = persisted.ID
					*dest[1].(*string) = persisted.Region
					*dest[2].(*string) = persisted.Phone
					*dest[3].(*bool) = persisted.IsPhoneVerified
					*dest[4].(*time.Time) = persisted.CreatedAt
					*dest[5].(*time.Time) = persisted.UpdatedAt
					return nil
				})
			})
			repository := NewAccountRepository(db)
			operation := repository.FindByPhone
			if method == "VerifyPhone" {
				operation = repository.VerifyPhone
			}
			got, err := operation(ctx, persisted.Phone)
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(got, &persisted) {
				t.Fatalf("%s() = %#v, want %#v", method, got, &persisted)
			}
		})
	}
}

func TestAccountRepositoryReadAndVerifyPhoneErrors(t *testing.T) {
	for _, method := range []string{"FindByPhone", "VerifyPhone"} {
		t.Run(method, func(t *testing.T) {
			for _, tt := range []struct {
				name string
				err  error
			}{
				{name: "missing", err: pgx.ErrNoRows},
				{name: "wrapped missing", err: fmt.Errorf("query: %w", pgx.ErrNoRows)},
				{name: "database failure", err: errors.New("database unavailable")},
				{name: "canceled", err: context.Canceled},
				{name: "deadline", err: context.DeadlineExceeded},
			} {
				t.Run(tt.name, func(t *testing.T) {
					db := queryRowFunc(func(context.Context, string, ...any) pgx.Row {
						return rowFunc(func(...any) error { return tt.err })
					})
					repository := NewAccountRepository(db)
					operation := repository.FindByPhone
					if method == "VerifyPhone" {
						operation = repository.VerifyPhone
					}
					got, err := operation(context.Background(), "+79990000001")
					if got != nil || !errors.Is(err, tt.err) {
						t.Fatalf("%s() = %#v, %v; want nil and preserved %v", method, got, err, tt.err)
					}
					if wantMissing := errors.Is(tt.err, pgx.ErrNoRows); errors.Is(err, domain.ErrAccountNotFound) != wantMissing {
						t.Fatalf("%s() missing-account error = %v, want %t", method, err, wantMissing)
					}
				})
			}
		})
	}
}
