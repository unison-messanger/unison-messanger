package avatars_repository

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/internal/profile"
)

type AvatarRepository interface {
	AddAvatar(ctx context.Context, userID, key, url string) (domain.User, error)
	DeleteAvatar(ctx context.Context, userID, avatarID string) (domain.User, error)
	GetUserAfterAvatarWrite(ctx context.Context, userID string) (domain.User, error)
}

type Repository struct {
	pool *pgxpool.Pool
}

var _ AvatarRepository = (*Repository)(nil)

func New(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// GetUserAfterAvatarWrite waits for a pending avatar transaction before reading the profile.
func (r *Repository) GetUserAfterAvatarWrite(ctx context.Context, userID string) (domain.User, error) {
	var user domain.User
	err := pgx.BeginTxFunc(ctx, r.pool, pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(tx pgx.Tx) error {
		if err := profile.Lock(ctx, tx, userID); err != nil {
			return err
		}
		var err error
		user, err = profile.Read(ctx, tx, userID)
		return profile.MapError(err)
	})
	if err != nil {
		return domain.User{}, fmt.Errorf("read user %q after avatar write: %w", userID, err)
	}
	return user, nil
}

func (r *Repository) AddAvatar(ctx context.Context, userID, key, url string) (domain.User, error) {
	user, err := r.changeAvatars(ctx, userID, func(tx pgx.Tx) error {
		result, err := tx.Exec(ctx, addAvatarQuery, userID, key, url, domain.MaxAvatarsPerUser)
		if err != nil {
			return err
		}
		if result.RowsAffected() == 0 {
			return domain.ErrAvatarLimitReached
		}
		return nil
	})
	if err != nil {
		return domain.User{}, fmt.Errorf("add avatar for user %q: %w", userID, err)
	}
	return user, nil
}

func (r *Repository) DeleteAvatar(ctx context.Context, userID, avatarID string) (domain.User, error) {
	user, err := r.changeAvatars(ctx, userID, func(tx pgx.Tx) error {
		var removed bool
		if err := tx.QueryRow(ctx, deleteAvatarQuery, userID, avatarID).Scan(&removed); err != nil {
			return err
		}
		if !removed {
			return domain.ErrAvatarNotFound
		}
		return nil
	})
	if err != nil {
		if errors.Is(err, domain.ErrUserNotFound) {
			err = domain.ErrAvatarNotFound
		}
		return domain.User{}, fmt.Errorf("delete avatar %q for user %q: %w", avatarID, userID, err)
	}
	return user, nil
}

func (r *Repository) changeAvatars(ctx context.Context, userID string, change func(pgx.Tx) error) (domain.User, error) {
	var user domain.User
	// Read Committed gives the write a fresh snapshot after waiting for the owner's lock.
	err := pgx.BeginTxFunc(ctx, r.pool, pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(tx pgx.Tx) error {
		if err := profile.Lock(ctx, tx, userID); err != nil {
			return err
		}
		if err := change(tx); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, updateAvatarOwnerQuery, userID); err != nil {
			return err
		}
		var err error
		user, err = profile.Read(ctx, tx, userID)
		return profile.MapError(err)
	})
	if err != nil {
		return domain.User{}, err
	}
	return user, nil
}
