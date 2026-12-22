package auth_test

import (
	"context"
	"errors"
	"testing"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/auth"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/jwt"
)

func TestLogoutKeepsOtherDeviceSignedIn(t *testing.T) {
	for _, currentDevice := range []string{"desktop", "mobile"} {
		t.Run(currentDevice, func(t *testing.T) {
			cache := miniredis.RunT(t)
			client := redis.NewClient(&redis.Options{Addr: cache.Addr()})
			defer client.Close()
			store := auth.NewTokenBlacklist(client)
			manager, err := jwt.New("device-logout-test-only", "15m", "7d")
			if err != nil {
				t.Fatal(err)
			}
			account := domain.Account{ID: "multi-device-user", Phone: "+12025550123", IsPhoneVerified: true}
			service := auth.New(legacyAccounts{account: account}, auth.Dependencies{Tokens: manager, Sessions: store})
			ctx := context.Background()
			devices := make(map[string]auth.TokenPair)
			ids := make(map[string]string)
			for _, device := range []string{"desktop", "mobile"} {
				initial, err := manager.Issue(account)
				if err != nil {
					t.Fatal(err)
				}
				pair, err := service.Refresh(ctx, initial.RefreshToken)
				if err != nil {
					t.Fatal(err)
				}
				claims, err := manager.VerifyAccess(pair.AccessToken)
				if err != nil || claims.SessionID == "" {
					t.Fatalf("%s has no managed device session: %v", device, err)
				}
				devices[device], ids[device] = pair, claims.SessionID
			}
			if ids["desktop"] == ids["mobile"] {
				t.Fatal("devices share a session ID")
			}
			otherDevice := "mobile"
			if currentDevice == "mobile" {
				otherDevice = "desktop"
			}
			current, other := devices[currentDevice], devices[otherDevice]
			if err := service.Logout(ctx, current.AccessToken, current.RefreshToken); err != nil {
				t.Fatal(err)
			}
			for _, raw := range []string{current.AccessToken, current.RefreshToken} {
				if revoked, err := store.IsRevoked(ctx, raw); err != nil || !revoked {
					t.Fatalf("logged out device remains active: revoked=%v, error=%v", revoked, err)
				}
			}
			if _, err := service.Refresh(ctx, current.RefreshToken); !errors.Is(err, domain.ErrInvalidCredentials) {
				t.Fatalf("logged out device can refresh: %v", err)
			}
			for _, raw := range []string{other.AccessToken, other.RefreshToken} {
				if revoked, err := store.IsRevoked(ctx, raw); err != nil || revoked {
					t.Fatalf("other device was signed out: revoked=%v, error=%v", revoked, err)
				}
			}
			sessions, err := service.ListSessions(ctx, other.AccessToken)
			if err != nil || len(sessions) != 1 || sessions[0].ID != ids[otherDevice] || !sessions[0].Current {
				t.Fatalf("remaining device sessions = %v, error = %v", sessions, err)
			}
			refreshed, err := service.Refresh(ctx, other.RefreshToken)
			if err != nil {
				t.Fatalf("other device cannot refresh: %v", err)
			}
			claims, err := manager.VerifyAccess(refreshed.AccessToken)
			if err != nil || claims.SessionID != ids[otherDevice] {
				t.Fatalf("other device session changed after refresh: %v", err)
			}
		})
	}
}
