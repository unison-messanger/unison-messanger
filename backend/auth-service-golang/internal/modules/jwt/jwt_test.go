package jwt

import (
	"errors"
	"strings"
	"testing"
	"time"

	jwtlib "github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/common-go/token"
)

const testSecret = "test-secret-for-JWT-manager"

func newTestManager(t *testing.T) *Manager {
	t.Helper()
	manager, err := New(testSecret, "15m", "7d")
	if err != nil {
		t.Fatal(err)
	}
	manager.now = func() time.Time { return time.Date(2026, 10, 20, 12, 0, 0, 0, time.UTC) }
	return manager
}

func TestIssueSharedClaimsAndExpiration(t *testing.T) {
	manager := newTestManager(t)
	account := domain.Account{ID: uuid.NewString(), Phone: "+79991234567"}
	pair, err := manager.Issue(account)
	if err != nil {
		t.Fatal(err)
	}
	access, err := manager.VerifyAccess(pair.AccessToken)
	if err != nil {
		t.Fatal(err)
	}
	refresh, err := manager.VerifyRefresh(pair.RefreshToken)
	if err != nil {
		t.Fatal(err)
	}
	if access.UserID != account.ID || access.Phone != account.Phone || !access.ExpiresAt.Equal(manager.now().Add(15*time.Minute)) {
		t.Fatalf("unexpected access claims: %+v", access)
	}
	if refresh.UserID != account.ID || refresh.Phone != account.Phone || !refresh.ExpiresAt.Equal(manager.now().Add(7*24*time.Hour)) {
		t.Fatalf("unexpected refresh claims: %+v", refresh)
	}
	// This matches the existing chat service claims, which ignores auth's extra
	// tokenType claim and keeps the same userId/phone/exp representation.
	var shared struct {
		UserID string `json:"userId"`
		Phone  string `json:"phone"`
		jwtlib.RegisteredClaims
	}
	if err := token.Verify(pair.AccessToken, []byte(testSecret), &shared, jwtlib.WithTimeFunc(manager.now)); err != nil {
		t.Fatalf("access token is incompatible with shared verifier: %v", err)
	}
	if shared.UserID != account.ID || shared.Phone != account.Phone || shared.IssuedAt == nil || !shared.IssuedAt.Time.Equal(manager.now()) {
		t.Fatalf("unexpected shared claims: %+v", shared)
	}
	if _, err := uuid.Parse(shared.ID); err != nil {
		t.Fatalf("token jti is not a UUID: %v", err)
	}
	if err := token.Verify(pair.RefreshToken, []byte(testSecret), &shared, jwtlib.WithTimeFunc(manager.now)); err == nil {
		t.Fatal("shared access verifier accepted refresh token")
	}
}

func TestTokenKindsCannotBeSwapped(t *testing.T) {
	manager := newTestManager(t)
	pair, err := manager.Issue(domain.Account{ID: uuid.NewString(), Phone: "+79991234567"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := manager.VerifyAccess(pair.RefreshToken); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("refresh accepted as access: %v", err)
	}
	if _, err := manager.VerifyRefresh(pair.AccessToken); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("access accepted as refresh: %v", err)
	}
}

func TestEveryIssuedTokenHasUniqueIDWithinSameSecond(t *testing.T) {
	manager := newTestManager(t)
	account := domain.Account{ID: uuid.NewString(), Phone: "+79991234567"}
	seen := make(map[string]bool)
	for range 3 {
		pair, err := manager.Issue(account)
		if err != nil {
			t.Fatal(err)
		}
		for _, raw := range []string{pair.AccessToken, pair.RefreshToken} {
			var value claims
			secret := manager.secret
			if raw == pair.RefreshToken {
				secret = manager.refreshSecret
			}
			if err := token.Verify(raw, secret, &value, jwtlib.WithTimeFunc(manager.now)); err != nil {
				t.Fatal(err)
			}
			if _, err := uuid.Parse(value.ID); err != nil {
				t.Fatalf("invalid jti: %v", err)
			}
			if seen[value.ID] {
				t.Fatal("same-second token rotation reused jti")
			}
			seen[value.ID] = true
		}
	}
}

func TestRejectsInvalidTokensWithoutLeakingDetails(t *testing.T) {
	manager := newTestManager(t)
	valid := func() claims {
		return claims{
			UserID: uuid.NewString(), Phone: "+79991234567", TokenType: "access",
			RegisteredClaims: jwtlib.RegisteredClaims{
				ExpiresAt: jwtlib.NewNumericDate(manager.now().Add(time.Minute)),
				ID:        uuid.NewString(),
			},
		}
	}
	tests := []struct {
		name   string
		change func(*claims)
		method jwtlib.SigningMethod
		secret string
	}{
		{name: "invalid signature", secret: "different-secret"},
		{name: "wrong algorithm", method: jwtlib.SigningMethodHS512},
		{name: "expired", change: func(c *claims) { c.ExpiresAt = jwtlib.NewNumericDate(manager.now()) }},
		{name: "missing expiration", change: func(c *claims) { c.ExpiresAt = nil }},
		{name: "missing user", change: func(c *claims) { c.UserID = "" }},
		{name: "missing phone", change: func(c *claims) { c.Phone = "" }},
		{name: "blank user", change: func(c *claims) { c.UserID = "  " }},
		{name: "missing kind with token ID", change: func(c *claims) { c.TokenType = "" }},
		{name: "unknown kind", change: func(c *claims) { c.TokenType = "unknown" }},
		{name: "wrong kind", change: func(c *claims) { c.TokenType = "refresh" }},
		{name: "missing token ID", change: func(c *claims) { c.ID = "" }},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			value := valid()
			if tc.change != nil {
				tc.change(&value)
			}
			method := tc.method
			if method == nil {
				method = jwtlib.SigningMethodHS256
			}
			secret := tc.secret
			if secret == "" {
				secret = testSecret
			}
			raw, err := jwtlib.NewWithClaims(method, value).SignedString([]byte(secret))
			if err != nil {
				t.Fatal(err)
			}
			if _, err := manager.VerifyAccess(raw); err != domain.ErrInvalidCredentials {
				t.Fatalf("expected generic invalid credentials, got %v", err)
			}
			if _, err := manager.VerifyForRevocation(raw); err != domain.ErrInvalidCredentials {
				t.Fatalf("invalid JWT accepted for revocation: %v", err)
			}
		})
	}
	for _, raw := range []string{"", "secret.invalid.token", "not-a-JWT"} {
		if _, err := manager.VerifyAccess(raw); err != domain.ErrInvalidCredentials {
			t.Fatalf("expected generic invalid credentials for malformed token, got %v", err)
		}
	}
}

func TestVerifyForRevocationAcceptsBothIssuedKinds(t *testing.T) {
	manager := newTestManager(t)
	now := manager.now
	account := domain.Account{ID: uuid.NewString(), Phone: "+79991234567"}
	pair, err := manager.Issue(account)
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range []struct {
		kind     string
		raw      string
		lifetime time.Duration
	}{{"access", pair.AccessToken, 15 * time.Minute}, {"refresh", pair.RefreshToken, 7 * 24 * time.Hour}} {
		t.Run(item.kind, func(t *testing.T) {
			defer func() { manager.now = now }()
			value, err := manager.VerifyForRevocation(item.raw)
			if err != nil {
				t.Fatalf("issued token must remain revocable: %v", err)
			}
			if value.UserID != account.ID || value.Phone != account.Phone || !value.ExpiresAt.Equal(manager.now().Add(item.lifetime)) {
				t.Fatalf("unexpected revocation claims: %+v", value)
			}
			manager.now = func() time.Time { return value.ExpiresAt }
			if _, err := manager.VerifyForRevocation(item.raw); !errors.Is(err, domain.ErrInvalidCredentials) {
				t.Fatalf("expired issued token accepted for revocation: %v", err)
			}
		})
	}
}

func TestVerifyForRevocationAcceptsLegacyNestTokens(t *testing.T) {
	manager := newTestManager(t)
	legacy := struct {
		UserID string `json:"userId"`
		Phone  string `json:"phone"`
		jwtlib.RegisteredClaims
	}{
		UserID: "legacy-nanoid-account",
		Phone:  "+79991234567",
		RegisteredClaims: jwtlib.RegisteredClaims{
			IssuedAt:  jwtlib.NewNumericDate(manager.now()),
			ExpiresAt: jwtlib.NewNumericDate(manager.now().Add(15 * time.Minute)),
		},
	}
	for _, lifetime := range []time.Duration{15 * time.Minute, 7 * 24 * time.Hour} {
		legacy.ExpiresAt = jwtlib.NewNumericDate(manager.now().Add(lifetime))
		raw, err := jwtlib.NewWithClaims(jwtlib.SigningMethodHS256, legacy).SignedString([]byte(testSecret))
		if err != nil {
			t.Fatal(err)
		}
		value, err := manager.VerifyForRevocation(raw)
		if err != nil {
			t.Fatalf("legacy Nest token must remain revocable through logout: %v", err)
		}
		if value.UserID != legacy.UserID || value.Phone != legacy.Phone || !value.ExpiresAt.Equal(legacy.ExpiresAt.Time) {
			t.Fatalf("unexpected legacy revocation claims: %+v", value)
		}
		if _, err := manager.VerifyAccess(raw); !errors.Is(err, domain.ErrInvalidCredentials) {
			t.Fatalf("legacy token accepted as typed access: %v", err)
		}
		if _, err := manager.VerifyRefresh(raw); !errors.Is(err, domain.ErrInvalidCredentials) {
			t.Fatalf("legacy token accepted for refresh: %v", err)
		}
	}
	// Even possession of the derived refresh key must not bypass its required
	// tokenType/jti claims; legacy compatibility is limited to the old base key.
	for _, test := range []struct {
		name   string
		key    []byte
		expiry *jwtlib.NumericDate
	}{
		{"derived refresh key", manager.refreshSecret, legacy.ExpiresAt},
		{"wrong signature", []byte("different-secret"), legacy.ExpiresAt},
		{"expired", []byte(testSecret), jwtlib.NewNumericDate(manager.now())},
		{"missing expiry", []byte(testSecret), nil},
	} {
		t.Run(test.name, func(t *testing.T) {
			value := legacy
			value.ExpiresAt = test.expiry
			raw, err := jwtlib.NewWithClaims(jwtlib.SigningMethodHS256, value).SignedString(test.key)
			if err != nil {
				t.Fatal(err)
			}
			if _, err := manager.VerifyForRevocation(raw); !errors.Is(err, domain.ErrInvalidCredentials) {
				t.Fatalf("invalid legacy token accepted for revocation: %v", err)
			}
		})
	}
}

func TestNewValidatesConfiguration(t *testing.T) {
	tests := []struct{ name, secret, access, refresh string }{
		{"empty secret", "", "15m", "7d"},
		{"blank secret", "  ", "15m", "7d"},
		{"empty access", testSecret, "", "7d"},
		{"zero access", testSecret, "0s", "7d"},
		{"negative access", testSecret, "-1m", "7d"},
		{"subsecond access", testSecret, "100ms", "7d"},
		{"invalid access", testSecret, "soon", "7d"},
		{"invalid refresh", testSecret, "15m", "soon"},
		{"zero refresh", testSecret, "15m", "0d"},
		{"negative refresh", testSecret, "15m", "-7d"},
		{"subsecond refresh", testSecret, "15m", "1ns"},
		{"overflow refresh", testSecret, "15m", "1e300d"},
		{"infinite refresh", testSecret, "15m", "+Infd"},
		{"NaN refresh", testSecret, "15m", "NaNd"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			manager, err := New(tc.secret, tc.access, tc.refresh)
			if err == nil || manager != nil {
				t.Fatal("invalid configuration was accepted")
			}
			if strings.Contains(err.Error(), testSecret) {
				t.Fatal("configuration error exposed secret")
			}
		})
	}
	manager, err := New(testSecret, "1h30m", "1.5d")
	if err != nil {
		t.Fatal(err)
	}
	if manager.accessLifetime != 90*time.Minute || manager.refreshLifetime != 36*time.Hour {
		t.Fatalf("unexpected lifetimes: access=%s, refresh=%s", manager.accessLifetime, manager.refreshLifetime)
	}
}
