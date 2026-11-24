package settings_service

import (
	"context"
	"fmt"

	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	settings_repository "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/settings"
)

type SettingsService struct {
	repository settings_repository.SettingsRepository
}

func NewSettingsService(repo settings_repository.SettingsRepository) *SettingsService {
	return &SettingsService{repository: repo}
}

func (s *SettingsService) GetSettings(ctx context.Context, userID string) (domain.Settings, error) {
	return s.repository.GetSettings(ctx, userID)
}

func (s *SettingsService) UpdateSettings(ctx context.Context, userID string, update domain.SettingsUpdate) (domain.Settings, error) {
	for _, setting := range []struct {
		field string
		value *domain.PrivacyOptions
	}{
		{field: "phone", value: update.CanSeePhone},
		{field: "last_seen", value: update.CanSeeLastSeen},
		{field: "profile_photos", value: update.CanSeeProfilePhotos},
	} {
		if setting.value != nil && !validPrivacyOption(*setting.value) {
			return domain.Settings{}, fmt.Errorf("%w: %s must be EVERYBODY, CONTACTS_ONLY or NOBODY", domain.ErrInvalidSettings, setting.field)
		}
	}
	if update.FontSize != nil && !validFontSize(*update.FontSize) {
		return domain.Settings{}, fmt.Errorf("%w: font_size must be SYSTEM, SIZE_XS, SIZE_S, SIZE_M, SIZE_L or SIZE_XL", domain.ErrInvalidSettings)
	}
	return s.repository.UpdateSettings(ctx, userID, update)
}

func validPrivacyOption(value domain.PrivacyOptions) bool {
	switch value {
	case domain.ALL, domain.CONTACTS_ONLY, domain.NONE:
		return true
	default:
		return false
	}
}

func validFontSize(value domain.FontSize) bool {
	switch value {
	case domain.SYSTEM, domain.SIZE_XS, domain.SIZE_S, domain.SIZE_M, domain.SIZE_L, domain.SIZE_XL:
		return true
	default:
		return false
	}
}
