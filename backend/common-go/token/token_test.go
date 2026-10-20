package token

import (
	"errors"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type testClaims struct {
	UserID string `json:"userId"`
	jwt.RegisteredClaims
}

func TestVerifyEnforcesSignatureAndExpiration(t *testing.T) {
	now := time.Unix(1_800_000_000, 0)
	const secret = "shared-secret"

	tests := []struct {
		name       string
		method     jwt.SigningMethod
		key        any
		expiration *jwt.NumericDate
		options    []jwt.ParserOption
		wantErr    error
	}{
		{
			name:       "valid",
			method:     jwt.SigningMethodHS256,
			key:        []byte(secret),
			expiration: jwt.NewNumericDate(now.Add(time.Minute)),
		},
		{
			name:       "wrong signing secret",
			method:     jwt.SigningMethodHS256,
			key:        []byte("other-secret"),
			expiration: jwt.NewNumericDate(now.Add(time.Minute)),
			wantErr:    jwt.ErrTokenSignatureInvalid,
		},
		{
			name:       "HS384 cannot be enabled by parser options",
			method:     jwt.SigningMethodHS384,
			key:        []byte(secret),
			expiration: jwt.NewNumericDate(now.Add(time.Minute)),
			options:    []jwt.ParserOption{jwt.WithValidMethods([]string{"HS384"})},
			wantErr:    jwt.ErrTokenSignatureInvalid,
		},
		{
			name:       "unsigned token",
			method:     jwt.SigningMethodNone,
			key:        jwt.UnsafeAllowNoneSignatureType,
			expiration: jwt.NewNumericDate(now.Add(time.Minute)),
			wantErr:    jwt.ErrTokenSignatureInvalid,
		},
		{
			name:    "missing expiration",
			method:  jwt.SigningMethodHS256,
			key:     []byte(secret),
			wantErr: jwt.ErrTokenRequiredClaimMissing,
		},
		{
			name:    "claims validation cannot be disabled",
			method:  jwt.SigningMethodHS256,
			key:     []byte(secret),
			options: []jwt.ParserOption{jwt.WithoutClaimsValidation()},
			wantErr: jwt.ErrTokenRequiredClaimMissing,
		},
		{
			name:       "expired",
			method:     jwt.SigningMethodHS256,
			key:        []byte(secret),
			expiration: jwt.NewNumericDate(now.Add(-time.Minute)),
			wantErr:    jwt.ErrTokenExpired,
		},
		{
			name:       "expired with validation disabled",
			method:     jwt.SigningMethodHS256,
			key:        []byte(secret),
			expiration: jwt.NewNumericDate(now.Add(-time.Minute)),
			options:    []jwt.ParserOption{jwt.WithoutClaimsValidation()},
			wantErr:    jwt.ErrTokenExpired,
		},
		{
			name:       "custom leeway",
			method:     jwt.SigningMethodHS256,
			key:        []byte(secret),
			expiration: jwt.NewNumericDate(now.Add(-4 * time.Second)),
			options:    []jwt.ParserOption{jwt.WithLeeway(5 * time.Second)},
		},
		{
			name:       "outside leeway",
			method:     jwt.SigningMethodHS256,
			key:        []byte(secret),
			expiration: jwt.NewNumericDate(now.Add(-6 * time.Second)),
			options:    []jwt.ParserOption{jwt.WithLeeway(5 * time.Second)},
			wantErr:    jwt.ErrTokenExpired,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			raw, err := jwt.NewWithClaims(tt.method, testClaims{
				UserID: "user-a",
				RegisteredClaims: jwt.RegisteredClaims{
					ExpiresAt: tt.expiration,
				},
			}).SignedString(tt.key)
			if err != nil {
				t.Fatal(err)
			}
			var claims testClaims
			options := append(tt.options, jwt.WithTimeFunc(func() time.Time { return now }))
			err = Verify(raw, []byte(secret), &claims, options...)
			if tt.wantErr != nil {
				if !errors.Is(err, tt.wantErr) {
					t.Fatalf("expected %v, got %v", tt.wantErr, err)
				}
				return
			}
			if err != nil {
				t.Fatalf("verify: %v", err)
			}
			if claims.UserID != "user-a" {
				t.Fatalf("custom claims were not decoded: %+v", claims)
			}
		})
	}
}

func TestBearer(t *testing.T) {
	for _, tt := range []struct{ header, want string }{
		{"Bearer access-token", "access-token"},
		{"Bearer    access-token \t", "access-token"},
		{"bearer access-token", ""},
		{"Basic access-token", ""},
		{" Bearer access-token", ""},
		{"Bearer", ""},
		{"Bearer ", ""},
		{"", ""},
	} {
		t.Run(tt.header, func(t *testing.T) {
			if got := Bearer(tt.header); got != tt.want {
				t.Fatalf("got %q, want %q", got, tt.want)
			}
		})
	}
}
