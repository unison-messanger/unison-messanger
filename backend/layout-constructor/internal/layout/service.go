// Package layout selects and validates published layouts using the canonical
// protobuf model shared by layout-constructor and gateway.
package layout

import (
	"context"
	"errors"
	"fmt"
	"strings"

	layoutv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/layout/v1"
)

var (
	ErrInvalidRequest = errors.New("invalid layout request")
	ErrNotFound       = errors.New("layout not found")
	ErrInvalidContent = errors.New("invalid stored layout")
	ErrUnavailable    = errors.New("layout storage unavailable")
)

// Repository returns the published layout for an exact screen/version/locale.
// Missing rows return ErrNotFound; malformed persisted data returns
// ErrInvalidContent. Other storage errors are classified by Service.
type Repository interface {
	Find(context.Context, layoutv1.Screen, uint32, string) (*layoutv1.GetLayoutResponse, error)
}

type Service struct {
	repository Repository
}

func NewService(repository Repository) *Service {
	return &Service{repository: repository}
}

// NormalizeLocale chooses the supported language from a language tag. Unknown
// languages and empty tags use Russian, the default publication locale.
func NormalizeLocale(locale string) string {
	language := strings.ToLower(strings.TrimSpace(locale))
	if index := strings.IndexAny(language, "-_"); index >= 0 {
		language = language[:index]
	}
	if language == "en" {
		return "en"
	}
	return "ru"
}

func (s *Service) GetLayout(ctx context.Context, request *layoutv1.GetLayoutRequest) (*layoutv1.GetLayoutResponse, error) {
	if request == nil {
		return nil, fmt.Errorf("%w: request is required", ErrInvalidRequest)
	}
	if request.Screen != layoutv1.Screen_SCREEN_AUTH && request.Screen != layoutv1.Screen_SCREEN_HOME {
		return nil, fmt.Errorf("%w: screen must be auth or home", ErrInvalidRequest)
	}
	if request.SchemaVersion != 1 {
		return nil, fmt.Errorf("%w: schema_version must be 1", ErrInvalidRequest)
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}

	locale := NormalizeLocale(request.Locale)
	response, err := s.find(ctx, request.Screen, request.SchemaVersion, locale)
	// Fall back only when the requested publication is absent. An invalid
	// publication or storage outage must stay visible to operations.
	if errors.Is(err, ErrNotFound) && locale != "ru" {
		return s.find(ctx, request.Screen, request.SchemaVersion, "ru")
	}
	return response, err
}

func (s *Service) find(ctx context.Context, screen layoutv1.Screen, version uint32, locale string) (*layoutv1.GetLayoutResponse, error) {
	response, err := s.repository.Find(ctx, screen, version, locale)
	if err != nil {
		switch {
		case errors.Is(err, context.Canceled), errors.Is(err, context.DeadlineExceeded),
			errors.Is(err, ErrNotFound), errors.Is(err, ErrInvalidContent):
			return nil, err
		default:
			return nil, fmt.Errorf("%w: %w", ErrUnavailable, err)
		}
	}
	if err := Validate(screen, response); err != nil {
		return nil, err
	}
	if response.SchemaVersion != version || response.Locale != locale {
		return nil, fmt.Errorf("%w: metadata does not match publication key", ErrInvalidContent)
	}
	return response, nil
}
