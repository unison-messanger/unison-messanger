package postgres

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
)

type QueryRower interface {
	QueryRow(ctx context.Context, query string, args ...any) pgx.Row
}

type AccountRepository struct {
	db QueryRower
}

func NewAccountRepository(db QueryRower) *AccountRepository {
	return &AccountRepository{db: db}
}

func (r *AccountRepository) Create(ctx context.Context, account domain.Account) (*domain.Account, error) {
	const query = `
		INSERT INTO accounts (id, region, phone, is_phone_verified, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, region, phone, is_phone_verified, created_at, updated_at
	`

	var created domain.Account
	err := r.db.QueryRow(ctx, query,
		account.ID,
		account.Region,
		account.Phone,
		account.IsPhoneVerified,
		account.CreatedAt,
		account.UpdatedAt,
	).Scan(
		&created.ID,
		&created.Region,
		&created.Phone,
		&created.IsPhoneVerified,
		&created.CreatedAt,
		&created.UpdatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == "accounts_phone_key" {
			return nil, fmt.Errorf("create account: %w: %w", domain.ErrAccountAlreadyExists, err)
		}
		return nil, fmt.Errorf("create account: %w", err)
	}

	return &created, nil
}

func (r *AccountRepository) FindByPhone(ctx context.Context, phone string) (*domain.Account, error) {
	const query = `
		SELECT id, region, phone, is_phone_verified, created_at, updated_at
		FROM accounts WHERE phone = $1 AND blocked_at IS NULL
	`
	account, err := scanAccount(r.db.QueryRow(ctx, query, phone))
	if err != nil {
		return nil, fmt.Errorf("find account by phone: %w", err)
	}
	return account, nil
}

func (r *AccountRepository) VerifyPhone(ctx context.Context, phone string) (*domain.Account, error) {
	const query = `
		UPDATE accounts SET is_phone_verified = TRUE, updated_at = CURRENT_TIMESTAMP
		WHERE phone = $1 AND blocked_at IS NULL
		RETURNING id, region, phone, is_phone_verified, created_at, updated_at
	`
	account, err := scanAccount(r.db.QueryRow(ctx, query, phone))
	if err != nil {
		return nil, fmt.Errorf("verify account phone: %w", err)
	}
	return account, nil
}

func scanAccount(row pgx.Row) (*domain.Account, error) {
	var account domain.Account
	err := row.Scan(&account.ID, &account.Region, &account.Phone,
		&account.IsPhoneVerified, &account.CreatedAt, &account.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, fmt.Errorf("%w: %w", domain.ErrAccountNotFound, err)
	}
	if err != nil {
		return nil, err
	}
	return &account, nil
}
