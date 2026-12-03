package auth

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"time"

	jwt "github.com/golang-jwt/jwt/v5"
	goredis "github.com/redis/go-redis/v9"
)

// Absolute expiry avoids extending token revocation by the network round trip.
// NX makes refresh-token rotation atomic and preserves an existing revocation.
var revokeTokenScript = goredis.NewScript(`
local now = redis.call('TIME')
local nowMillis = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
if tonumber(ARGV[1]) <= nowMillis then
    return 0
end
if redis.call('SET', KEYS[1], '1', 'PXAT', ARGV[1], 'NX') then
    return 1
end
return 0
`)

type TokenBlacklist struct {
	client *goredis.Client
}

func NewTokenBlacklist(client *goredis.Client) *TokenBlacklist {
	return &TokenBlacklist{client: client}
}

func (s *TokenBlacklist) IsRevoked(ctx context.Context, raw string) (bool, error) {
	exists, err := s.client.Exists(ctx, sessionKey(raw)).Result()
	if err != nil {
		return false, fmt.Errorf("check token revocation: %w", err)
	}
	if exists != 0 {
		return true, nil
	}
	// Callers validate the token signature before checking revocation. Older
	// JWTs without a session ID use the token-specific blacklist only.
	var claims struct {
		UserID    string `json:"userId"`
		SessionID string `json:"sid"`
		jwt.RegisteredClaims
	}
	if _, _, err := jwt.NewParser().ParseUnverified(raw, &claims); err != nil || claims.SessionID == "" {
		return false, nil
	}
	active, err := s.client.Exists(ctx, deviceSessionKey(claims.UserID, claims.SessionID)).Result()
	return active == 0, err
}

func (s *TokenBlacklist) Revoke(ctx context.Context, raw string, expiresAt time.Time) error {
	if _, err := s.consume(ctx, raw, expiresAt); err != nil {
		return fmt.Errorf("revoke token: %w", err)
	}
	return nil
}

func (s *TokenBlacklist) ConsumeRefresh(ctx context.Context, raw string, expiresAt time.Time) (bool, error) {
	consumed, err := s.consume(ctx, raw, expiresAt)
	if err != nil {
		return false, fmt.Errorf("consume refresh token: %w", err)
	}
	return consumed, nil
}

func (s *TokenBlacklist) consume(ctx context.Context, raw string, expiresAt time.Time) (bool, error) {
	if !expiresAt.After(time.Now()) {
		return false, nil
	}
	consumed, err := revokeTokenScript.Run(ctx, s.client,
		[]string{sessionKey(raw)}, expiresAt.UnixMilli()).Int()
	return consumed == 1, err
}

func sessionKey(raw string) string {
	hash := sha256.Sum256([]byte(raw))
	return "jwt:blacklist:" + hex.EncodeToString(hash[:])
}
