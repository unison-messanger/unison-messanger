package layout

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"testing"

	layoutv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/layout/v1"
	"google.golang.org/protobuf/encoding/protojson"
)

type repositoryFunc func(context.Context, layoutv1.Screen, uint32, string) (*layoutv1.GetLayoutResponse, error)

func (f repositoryFunc) Find(ctx context.Context, screen layoutv1.Screen, version uint32, locale string) (*layoutv1.GetLayoutResponse, error) {
	return f(ctx, screen, version, locale)
}

func fixture(t *testing.T, locale, screen string) *layoutv1.GetLayoutResponse {
	t.Helper()
	data, err := os.ReadFile(filepath.Join("..", "..", "..", "contracts", "layouts", "v1", "examples", locale, screen+".json"))
	if err != nil {
		t.Fatal(err)
	}
	response := new(layoutv1.GetLayoutResponse)
	if err := protojson.Unmarshal(data, response); err != nil {
		t.Fatal(err)
	}
	return response
}

func TestNormalizeLocale(t *testing.T) {
	for input, want := range map[string]string{
		"": "ru", "ru": "ru", " RU-ru ": "ru", "en": "en", " EN-us ": "en", "en_GB": "en",
		"fr-FR": "ru", "english": "ru", "-en": "ru", "en_US_POSIX": "en",
	} {
		if got := NormalizeLocale(input); got != want {
			t.Errorf("NormalizeLocale(%q) = %q, want %q", input, got, want)
		}
	}
}

func TestServiceRejectsInvalidRequestBeforeStorage(t *testing.T) {
	service := NewService(repositoryFunc(func(context.Context, layoutv1.Screen, uint32, string) (*layoutv1.GetLayoutResponse, error) {
		t.Fatal("invalid request reached storage")
		return nil, nil
	}))
	for _, request := range []*layoutv1.GetLayoutRequest{
		nil,
		{Screen: layoutv1.Screen_SCREEN_UNSPECIFIED, SchemaVersion: 1},
		{Screen: layoutv1.Screen(100), SchemaVersion: 1},
		{Screen: layoutv1.Screen_SCREEN_AUTH},
		{Screen: layoutv1.Screen_SCREEN_HOME, SchemaVersion: 2},
	} {
		response, err := service.GetLayout(context.Background(), request)
		if response != nil || !errors.Is(err, ErrInvalidRequest) {
			t.Errorf("GetLayout(%v) = %v, %v; want invalid request", request, response, err)
		}
	}
}

func TestServiceSelectsNormalizedLocaleAndExactKey(t *testing.T) {
	want := fixture(t, "en", "home")
	calls := 0
	service := NewService(repositoryFunc(func(_ context.Context, screen layoutv1.Screen, version uint32, locale string) (*layoutv1.GetLayoutResponse, error) {
		calls++
		if screen != layoutv1.Screen_SCREEN_HOME || version != 1 || locale != "en" {
			t.Fatalf("wrong lookup key: %v/%d/%s", screen, version, locale)
		}
		return want, nil
	}))
	response, err := service.GetLayout(context.Background(), &layoutv1.GetLayoutRequest{Screen: layoutv1.Screen_SCREEN_HOME, SchemaVersion: 1, Locale: " EN-us "})
	if err != nil || response != want || calls != 1 {
		t.Fatalf("GetLayout = %v, %v (%d calls)", response, err, calls)
	}
}

func TestServiceFallsBackOnlyForMissingPublication(t *testing.T) {
	storageError := errors.New("database connection failed")
	for _, tc := range []struct {
		name      string
		error     error
		wantError error
		wantCalls int
	}{
		{"missing", fmt.Errorf("missing: %w", ErrNotFound), nil, 2},
		{"invalid", fmt.Errorf("bad JSON: %w", ErrInvalidContent), ErrInvalidContent, 1},
		{"storage failure", storageError, ErrUnavailable, 1},
		{"canceled", context.Canceled, context.Canceled, 1},
		{"deadline", context.DeadlineExceeded, context.DeadlineExceeded, 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			calls := 0
			service := NewService(repositoryFunc(func(_ context.Context, _ layoutv1.Screen, _ uint32, locale string) (*layoutv1.GetLayoutResponse, error) {
				calls++
				if locale == "en" {
					return nil, tc.error
				}
				if locale != "ru" {
					t.Fatalf("unexpected locale: %s", locale)
				}
				return fixture(t, "ru", "auth"), nil
			}))
			response, err := service.GetLayout(context.Background(), &layoutv1.GetLayoutRequest{Screen: layoutv1.Screen_SCREEN_AUTH, SchemaVersion: 1, Locale: "en"})
			if calls != tc.wantCalls || !errors.Is(err, tc.wantError) {
				t.Fatalf("GetLayout error = %v, calls = %d; want %v, %d", err, calls, tc.wantError, tc.wantCalls)
			}
			if err == nil && response.GetLocale() != "ru" {
				t.Fatalf("fallback response locale = %q", response.GetLocale())
			}
			if err != nil && response != nil {
				t.Fatal("error returned alongside layout data")
			}
			if tc.error == storageError && !errors.Is(err, storageError) {
				t.Fatal("storage cause was lost")
			}
		})
	}
}

func TestServiceMissingDefaultDoesNotRetry(t *testing.T) {
	calls := 0
	service := NewService(repositoryFunc(func(context.Context, layoutv1.Screen, uint32, string) (*layoutv1.GetLayoutResponse, error) {
		calls++
		return nil, ErrNotFound
	}))
	response, err := service.GetLayout(context.Background(), &layoutv1.GetLayoutRequest{Screen: layoutv1.Screen_SCREEN_AUTH, SchemaVersion: 1, Locale: "de"})
	if response != nil || !errors.Is(err, ErrNotFound) || calls != 1 {
		t.Fatalf("GetLayout = %v, %v (%d calls)", response, err, calls)
	}
}

func TestServiceRejectsMismatchedAndInvalidStoredContent(t *testing.T) {
	for _, tc := range []struct {
		name   string
		mutate func(*layoutv1.GetLayoutResponse)
	}{
		{"wrong locale", func(response *layoutv1.GetLayoutResponse) { response.Locale = "en" }},
		{"wrong schema", func(response *layoutv1.GetLayoutResponse) { response.SchemaVersion = 2 }},
		{"wrong branch", func(response *layoutv1.GetLayoutResponse) {
			response.Content = &layoutv1.GetLayoutResponse_Home{Home: fixture(t, "ru", "home").GetHome()}
		}},
		{"missing required field", func(response *layoutv1.GetLayoutResponse) { response.GetAuth().Brand = nil }},
	} {
		t.Run(tc.name, func(t *testing.T) {
			stored := fixture(t, "ru", "auth")
			tc.mutate(stored)
			service := NewService(repositoryFunc(func(context.Context, layoutv1.Screen, uint32, string) (*layoutv1.GetLayoutResponse, error) {
				return stored, nil
			}))
			response, err := service.GetLayout(context.Background(), &layoutv1.GetLayoutRequest{Screen: layoutv1.Screen_SCREEN_AUTH, SchemaVersion: 1, Locale: "ru"})
			if response != nil || !errors.Is(err, ErrInvalidContent) {
				t.Fatalf("GetLayout = %v, %v; want invalid content without response", response, err)
			}
		})
	}
}

func TestServiceHonorsCanceledContextBeforeStorage(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	service := NewService(repositoryFunc(func(context.Context, layoutv1.Screen, uint32, string) (*layoutv1.GetLayoutResponse, error) {
		t.Fatal("canceled request reached storage")
		return nil, nil
	}))
	response, err := service.GetLayout(ctx, &layoutv1.GetLayoutRequest{Screen: layoutv1.Screen_SCREEN_AUTH, SchemaVersion: 1})
	if response != nil || !errors.Is(err, context.Canceled) {
		t.Fatalf("GetLayout = %v, %v", response, err)
	}
}
