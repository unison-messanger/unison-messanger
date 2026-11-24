package domain

import (
	"errors"
	"time"
)

var (
	ErrUserNotFound       = errors.New("user not found")
	ErrUserAlreadyExists  = errors.New("user already exists")
	ErrUsernameTaken      = errors.New("username is already taken")
	ErrAvatarNotFound     = errors.New("avatar not found")
	ErrAvatarLimitReached = errors.New("avatar limit reached")
	ErrInvalidAvatar      = errors.New("invalid avatar")
	ErrInvalidSettings    = errors.New("invalid settings")
)

const (
	MaxAvatarsPerUser = 10
	MaxAvatarSize     = 32 << 20
)

type User struct {
	ID          string
	UserName    string
	DisplayName string
	Bio         string
	CreatedAt   time.Time
	UpdatedAt   time.Time
	Avatars     []Avatar
	Settings    Settings
}

// UserUpdate leaves nil fields unchanged and clears fields given an empty string.
type UserUpdate struct {
	UserName    *string
	DisplayName *string
	Bio         *string
}

type Avatar struct {
	ID        string    `json:"id"`
	Key       string    `json:"key"`
	Url       string    `json:"url"`
	CreatedAt time.Time `json:"created_at"`
}

type PrivacyOptions string

const (
	ALL           PrivacyOptions = "EVERYBODY"
	CONTACTS_ONLY PrivacyOptions = "CONTACTS_ONLY"
	NONE          PrivacyOptions = "NOBODY"
)

type FontSize string

const (
	SIZE_XS FontSize = "SIZE_XS"
	SIZE_S  FontSize = "SIZE_S"
	SIZE_M  FontSize = "SIZE_M"
	SIZE_L  FontSize = "SIZE_L"
	SIZE_XL FontSize = "SIZE_XL"
	SYSTEM  FontSize = "SYSTEM"
)

type Settings struct {
	LocaleLanguage        string
	Theme                 string
	ChatTheme             string
	CanSeePhone           PrivacyOptions
	CanSeeLastSeen        PrivacyOptions
	CanSeeProfilePhotos   PrivacyOptions
	FontSize              FontSize
	PersonalColorsProfile string
	PersonalColorsName    string
}

// SettingsUpdate leaves nil fields unchanged.
type SettingsUpdate struct {
	LocaleLanguage        *string
	Theme                 *string
	ChatTheme             *string
	CanSeePhone           *PrivacyOptions
	CanSeeLastSeen        *PrivacyOptions
	CanSeeProfilePhotos   *PrivacyOptions
	FontSize              *FontSize
	PersonalColorsProfile *string
	PersonalColorsName    *string
}
