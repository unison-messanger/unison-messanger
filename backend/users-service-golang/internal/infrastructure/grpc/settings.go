package grpcserver

import (
	"context"
	"strings"

	usersv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/users/v1"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type SettingsService interface {
	GetSettings(ctx context.Context, userID string) (domain.Settings, error)
	UpdateSettings(ctx context.Context, userID string, update domain.SettingsUpdate) (domain.Settings, error)
}

func (h *UsersHandler) GetSettings(ctx context.Context, req *usersv1.GetSettingsRequest) (*usersv1.UserSettings, error) {
	if strings.TrimSpace(req.GetUserId()) == "" {
		return nil, status.Error(codes.InvalidArgument, "user_id is required")
	}
	settings, err := h.settings.GetSettings(ctx, req.GetUserId())
	if err != nil {
		return nil, h.rpcError("GetSettings", err)
	}
	return toSettings(settings), nil
}

func (h *UsersHandler) UpdateSettings(ctx context.Context, req *usersv1.UpdateSettingsRequest) (*usersv1.UserSettings, error) {
	if strings.TrimSpace(req.GetUserId()) == "" {
		return nil, status.Error(codes.InvalidArgument, "user_id is required")
	}
	settings, err := h.settings.UpdateSettings(ctx, req.GetUserId(), domain.SettingsUpdate{
		LocaleLanguage:        req.LocaleLanguage,
		Theme:                 req.Theme,
		ChatTheme:             req.ChatTheme,
		CanSeePhone:           (*domain.PrivacyOptions)(req.Phone),
		CanSeeLastSeen:        (*domain.PrivacyOptions)(req.LastSeen),
		CanSeeProfilePhotos:   (*domain.PrivacyOptions)(req.ProfilePhotos),
		FontSize:              (*domain.FontSize)(req.FontSize),
		PersonalColorsProfile: req.PersonalColorsProfile,
		PersonalColorsName:    req.PersonalColorsName,
	})
	if err != nil {
		return nil, h.rpcError("UpdateSettings", err)
	}
	return toSettings(settings), nil
}

func toSettings(settings domain.Settings) *usersv1.UserSettings {
	return &usersv1.UserSettings{
		LocaleLanguage:        settings.LocaleLanguage,
		Theme:                 settings.Theme,
		ChatTheme:             settings.ChatTheme,
		Phone:                 string(settings.CanSeePhone),
		LastSeen:              string(settings.CanSeeLastSeen),
		ProfilePhotos:         string(settings.CanSeeProfilePhotos),
		FontSize:              string(settings.FontSize),
		PersonalColorsProfile: settings.PersonalColorsProfile,
		PersonalColorsName:    settings.PersonalColorsName,
	}
}
