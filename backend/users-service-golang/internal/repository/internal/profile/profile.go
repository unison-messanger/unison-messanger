package profile

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
)

type RowQuerier interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// Lock serializes changes to a user's avatar history with profile deletion.
func Lock(ctx context.Context, tx pgx.Tx, id string) error {
	var lockedID string
	return MapError(tx.QueryRow(ctx, lockUserQuery, id).Scan(&lockedID))
}

// Read loads the profile using the caller's pool or active transaction.
func Read(ctx context.Context, db RowQuerier, id string) (domain.User, error) {
	return Scan(db.QueryRow(ctx, getUserQuery, id))
}

// Scan reads the shared profile projection from either a query row or an iterator.
func Scan(row pgx.Row) (domain.User, error) {
	var user domain.User
	destinations := []any{
		&user.ID, &user.UserName, &user.DisplayName, &user.Bio,
		&user.CreatedAt, &user.UpdatedAt,
	}
	destinations = append(destinations, SettingsScanTargets(&user.Settings)...)
	destinations = append(destinations, &user.Avatars)
	err := row.Scan(destinations...)
	return user, err
}

// SettingsScanTargets matches the order of SettingsColumns.
func SettingsScanTargets(settings *domain.Settings) []any {
	return []any{
		&settings.LocaleLanguage, &settings.Theme, &settings.ChatTheme,
		&settings.CanSeePhone, &settings.CanSeeLastSeen, &settings.CanSeeProfilePhotos,
		&settings.FontSize, &settings.PersonalColorsProfile, &settings.PersonalColorsName,
	}
}

// MapError adds the profile's domain error while preserving the underlying database error.
func MapError(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return fmt.Errorf("%w: %w", domain.ErrUserNotFound, err)
	}
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		switch pgErr.ConstraintName {
		case "users_pkey":
			return fmt.Errorf("%w: %w", domain.ErrUserAlreadyExists, err)
		case "users_username_key":
			return fmt.Errorf("%w: %w", domain.ErrUsernameTaken, err)
		}
	}
	return err
}
