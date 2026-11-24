package users_repository

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/internal/profile"
)

type UsersRepository interface {
	GetUser(ctx context.Context, id string) (domain.User, error)
	SearchUsers(ctx context.Context, query, excludeUserID string, limit int) ([]domain.User, error)
	CreateUser(ctx context.Context, user domain.User) (domain.User, error)
	UpdateUser(ctx context.Context, id string, update domain.UserUpdate) (domain.User, error)
	DeleteUser(ctx context.Context, id string) error
}

type Repository struct {
	pool *pgxpool.Pool
}

var _ UsersRepository = (*Repository)(nil)

func New(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

func (r *Repository) GetUser(ctx context.Context, id string) (domain.User, error) {
	user, err := profile.Read(ctx, r.pool, id)
	if err != nil {
		return domain.User{}, fmt.Errorf("get user %q: %w", id, profile.MapError(err))
	}
	return user, nil
}

func (r *Repository) SearchUsers(ctx context.Context, query, excludeUserID string, limit int) ([]domain.User, error) {
	rows, err := r.pool.Query(ctx, searchUsersQuery, query, excludeUserID, limit)
	if err != nil {
		return nil, fmt.Errorf("search users: %w", err)
	}
	users, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.User, error) {
		return profile.Scan(row)
	})
	if err != nil {
		return nil, fmt.Errorf("search users: %w", err)
	}
	return users, nil
}

func (r *Repository) CreateUser(ctx context.Context, user domain.User) (domain.User, error) {
	var created domain.User
	err := pgx.BeginFunc(ctx, r.pool, func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, createUserQuery, user.ID, user.UserName, user.DisplayName, user.Bio)
		if err != nil {
			return err
		}

		created, err = profile.Read(ctx, tx, user.ID)
		return err
	})
	if err != nil {
		return domain.User{}, fmt.Errorf("create user %q: %w", user.ID, profile.MapError(err))
	}
	return created, nil
}

func (r *Repository) UpdateUser(ctx context.Context, id string, update domain.UserUpdate) (domain.User, error) {
	if update.UserName == nil && update.DisplayName == nil && update.Bio == nil {
		return r.GetUser(ctx, id)
	}

	var updated domain.User
	err := pgx.BeginFunc(ctx, r.pool, func(tx pgx.Tx) error {
		result, err := tx.Exec(ctx, updateUserQuery, id, update.UserName, update.DisplayName, update.Bio)
		if err != nil {
			return err
		}
		if result.RowsAffected() == 0 {
			return pgx.ErrNoRows
		}

		updated, err = profile.Read(ctx, tx, id)
		return err
	})
	if err != nil {
		return domain.User{}, fmt.Errorf("update user %q: %w", id, profile.MapError(err))
	}
	return updated, nil
}

func (r *Repository) DeleteUser(ctx context.Context, id string) error {
	err := pgx.BeginTxFunc(ctx, r.pool, pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(tx pgx.Tx) error {
		if err := profile.Lock(ctx, tx, id); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, enqueueAvatarDeletionsQuery, id); err != nil {
			return err
		}
		_, err := tx.Exec(ctx, deleteUserQuery, id)
		return err
	})
	if err != nil {
		return fmt.Errorf("delete user %q with avatars: %w", id, err)
	}
	return nil
}
