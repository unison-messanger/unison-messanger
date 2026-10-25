package otp

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"math/big"
	"time"

	goredis "github.com/redis/go-redis/v9"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
)

// The key names and SHA-256 encoding are shared with the Nest auth service.
var issueOTPScript = goredis.NewScript(`
if redis.call('EXISTS', KEYS[2]) == 1 then
    return -math.max(1, math.ceil(redis.call('PTTL', KEYS[2]) / 1000))
end
redis.call('SET', KEYS[1], ARGV[1], 'EX', 300)
redis.call('SET', KEYS[2], '1', 'EX', 60)
redis.call('DEL', KEYS[3])
return 1
`)

var consumeOTPScript = goredis.NewScript(`
local stored = redis.call('GET', KEYS[1])
if not stored then
    return 0
end
if stored ~= ARGV[1] then
    local attempts = redis.call('INCR', KEYS[2])
    if attempts == 1 then
        redis.call('PEXPIRE', KEYS[2], redis.call('PTTL', KEYS[1]))
    end
    if attempts >= 5 then
        redis.call('DEL', KEYS[1], KEYS[2])
    end
    return 0
end
redis.call('DEL', KEYS[1], KEYS[2])
return 1
`)

var revokeOTPScript = goredis.NewScript(`
if redis.call('GET', KEYS[1]) == ARGV[1] then
    redis.call('DEL', KEYS[1], KEYS[2], KEYS[3])
end
return 1
`)

type Service struct {
	client *goredis.Client
}

func NewService(client *goredis.Client) *Service {
	return &Service{client: client}
}

func (s *Service) Issue(ctx context.Context, phone string) (string, error) {
	number, err := rand.Int(rand.Reader, big.NewInt(1_000_000))
	if err != nil {
		return "", fmt.Errorf("generate verification code: %w", err)
	}
	code := fmt.Sprintf("%06d", number.Int64())
	issued, err := issueOTPScript.Run(ctx, s.client, otpKeys(phone), hashValue(code)).Int()
	if err != nil {
		return "", fmt.Errorf("store verification code: %w", err)
	}
	if issued < 0 {
		return "", &domain.OTPRateLimitError{RetryAfter: time.Duration(-issued) * time.Second}
	}
	return code, nil
}

func (s *Service) Consume(ctx context.Context, phone, code string) error {
	consumed, err := consumeOTPScript.Run(ctx, s.client,
		[]string{"otp:" + phone, "otp:attempts:" + phone}, hashValue(code)).Int()
	if err != nil {
		return fmt.Errorf("consume verification code: %w", err)
	}
	if consumed == 0 {
		return domain.ErrInvalidCredentials
	}
	return nil
}

// Revoke compensates for a failed notification without removing a newer code.
func (s *Service) Revoke(ctx context.Context, phone, code string) error {
	if err := revokeOTPScript.Run(ctx, s.client, otpKeys(phone), hashValue(code)).Err(); err != nil {
		return fmt.Errorf("revoke verification code: %w", err)
	}
	return nil
}

func otpKeys(phone string) []string {
	return []string{"otp:" + phone, "otp:cooldown:" + phone, "otp:attempts:" + phone}
}

func hashValue(value string) string {
	hash := sha256.Sum256([]byte(value))
	return hex.EncodeToString(hash[:])
}
