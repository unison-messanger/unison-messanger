package auth_test

import (
	"context"
	"errors"
	"sync"
	"testing"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/auth"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/jwt"
)

func TestLegacyRefreshCreatesOneManagedDevice(t *testing.T) {
	cache := miniredis.RunT(t)
	client := redis.NewClient(&redis.Options{Addr: cache.Addr()})
	defer client.Close()
	store := auth.NewTokenBlacklist(client)
	manager, err := jwt.New("device-verification-only", "15m", "7d")
	if err != nil {
		t.Fatal(err)
	}
	account := domain.Account{ID: "legacy-user", Phone: "+12025550123", IsPhoneVerified: true}
	old, err := manager.Issue(account)
	if err != nil {
		t.Fatal(err)
	}
	service := auth.New(legacyAccounts{account: account}, auth.Dependencies{Tokens: manager, Sessions: store})
	type result struct {
		pair auth.TokenPair
		err  error
	}
	results := make(chan result, 2)
	var calls sync.WaitGroup
	ctx := context.Background()
	for range 2 {
		calls.Go(func() {
			pair, err := service.Refresh(ctx, old.RefreshToken)
			results <- result{pair, err}
		})
	}
	calls.Wait()
	close(results)
	var success auth.TokenPair
	for current := range results {
		if current.err == nil {
			if success.AccessToken != "" {
				t.Fatal("both requests refreshed the legacy credentials")
			}
			success = current.pair
		} else if !errors.Is(current.err, domain.ErrInvalidCredentials) {
			t.Fatal(current.err)
		}
	}
	claims, err := manager.VerifyAccess(success.AccessToken)
	if err != nil || claims.SessionID == "" {
		t.Fatalf("new access token has no managed session: %v", err)
	}
	devices, err := service.ListSessions(ctx, success.AccessToken)
	if err != nil || len(devices) != 1 || devices[0].ID != claims.SessionID || !devices[0].Current {
		t.Fatalf("managed devices: %v, error: %v", devices, err)
	}
	replayed, err := store.IsRevoked(ctx, old.RefreshToken)
	if err != nil || !replayed {
		t.Fatalf("old refresh token remains active: %v, error: %v", !replayed, err)
	}
}

type legacyAccounts struct {
	auth.AccountRepository
	account domain.Account
}

func (s legacyAccounts) FindByPhone(context.Context, string) (*domain.Account, error) {
	return &s.account, nil
}
