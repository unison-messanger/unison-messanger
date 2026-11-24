package settings_repository

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/internal/profile"
)

type SettingsRepository interface {
	GetSettings(ctx context.Context, userID string) (domain.Settings, error)
	UpdateSettings(ctx context.Context, userID string, update domain.SettingsUpdate) (domain.Settings, error)
}

type Repository struct {
	pool *pgxpool.Pool
}

var _ SettingsRepository = (*Repository)(nil)

func New(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

func (r *Repository) GetSettings(ctx context.Context, userID string) (domain.Settings, error) {
	var settings domain.Settings
	err := r.pool.QueryRow(ctx, getSettingsQuery, userID).Scan(profile.SettingsScanTargets(&settings)...)
	if err != nil {
		return domain.Settings{}, fmt.Errorf("get settings for user %q: %w", userID, profile.MapError(err))
	}
	return settings, nil
}

func (r *Repository) UpdateSettings(ctx context.Context, userID string, update domain.SettingsUpdate) (domain.Settings, error) {
	if update == (domain.SettingsUpdate{}) {
		return r.GetSettings(ctx, userID)
	}

	var settings domain.Settings
	err := r.pool.QueryRow(ctx, upsertSettingsQuery,
		userID, update.LocaleLanguage, update.Theme, update.ChatTheme,
		update.CanSeePhone, update.CanSeeLastSeen, update.CanSeeProfilePhotos,
		update.FontSize, update.PersonalColorsProfile, update.PersonalColorsName,
	).Scan(profile.SettingsScanTargets(&settings)...)
	if err != nil {
		return domain.Settings{}, fmt.Errorf("update settings for user %q: %w", userID, profile.MapError(err))
	}
	return settings, nil
}
