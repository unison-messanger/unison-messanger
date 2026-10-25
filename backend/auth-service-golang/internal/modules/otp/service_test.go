package otp

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strconv"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	goredis "github.com/redis/go-redis/v9"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
)

func newTestRedis(t *testing.T) (*miniredis.Miniredis, *goredis.Client) {
	t.Helper()
	server := miniredis.RunT(t)
	client := goredis.NewClient(&goredis.Options{Addr: server.Addr(), MaxRetries: -1})
	t.Cleanup(func() { _ = client.Close() })
	return server, client
}

func TestOTPIssueCompatibilityCooldownAndExpiry(t *testing.T) {
	server, client := newTestRedis(t)
	store := NewService(client)
	ctx := context.Background()
	phone := "+79990000001"
	code, err := store.Issue(ctx, phone)
	if err != nil {
		t.Fatal(err)
	}
	if len(code) != 6 {
		t.Fatalf("code length = %d, want 6", len(code))
	}
	if _, err := strconv.Atoi(code); err != nil {
		t.Fatal("code must contain only digits")
	}
	hash := sha256.Sum256([]byte(code))
	stored, err := server.Get("otp:" + phone)
	if err != nil || stored != hex.EncodeToString(hash[:]) {
		t.Fatal("OTP must use the shared key and SHA-256 hex format")
	}
	if got := server.TTL("otp:" + phone); got != 5*time.Minute {
		t.Fatalf("OTP TTL = %s, want 5m", got)
	}
	if got := server.TTL("otp:cooldown:" + phone); got != time.Minute {
		t.Fatalf("cooldown TTL = %s, want 1m", got)
	}
	if _, err := store.Issue(ctx, phone); !errors.Is(err, domain.ErrOTPRateLimited) {
		t.Fatalf("second issue error = %v, want rate limit", err)
	}
	server.FastForward(17 * time.Second)
	_, err = store.Issue(ctx, phone)
	var limited *domain.OTPRateLimitError
	if !errors.As(err, &limited) || limited.RetryAfter != 43*time.Second {
		t.Fatalf("cooldown = %v, want 43 seconds remaining", err)
	}
	if current, _ := server.Get("otp:" + phone); current != stored {
		t.Fatal("rate-limited issue replaced the current code")
	}
	server.FastForward(43 * time.Second)
	if _, err := store.Issue(ctx, phone); err != nil {
		t.Fatalf("issue after cooldown: %v", err)
	}
	server.FastForward(5 * time.Minute)
	if err := store.Consume(ctx, phone, code); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("expired OTP error = %v, want invalid credentials", err)
	}
}

func TestOTPConsumeSingleUse(t *testing.T) {
	server, client := newTestRedis(t)
	store := NewService(client)
	ctx := context.Background()
	phone := "+79990000002"
	code, err := store.Issue(ctx, phone)
	if err != nil {
		t.Fatal(err)
	}
	if err := store.Consume(ctx, phone, code); err != nil {
		t.Fatal(err)
	}
	if err := store.Consume(ctx, phone, code); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("replayed OTP error = %v, want invalid credentials", err)
	}
	if !server.Exists("otp:cooldown:" + phone) {
		t.Fatal("successful verification must retain the request cooldown")
	}
}

func TestOTPWrongAttemptsLimitAndExpiry(t *testing.T) {
	server, client := newTestRedis(t)
	store := NewService(client)
	ctx := context.Background()
	phone := "+79990000003"
	code, err := store.Issue(ctx, phone)
	if err != nil {
		t.Fatal(err)
	}
	server.FastForward(2 * time.Minute)
	if err := store.Consume(ctx, phone, "wrong"); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("wrong OTP error = %v, want invalid credentials", err)
	}
	if got := server.TTL("otp:attempts:" + phone); got != 3*time.Minute {
		t.Fatalf("attempt counter TTL = %s, want remaining OTP TTL", got)
	}
	server.FastForward(30 * time.Second)
	for range 4 {
		if err := store.Consume(ctx, phone, "wrong"); !errors.Is(err, domain.ErrInvalidCredentials) {
			t.Fatalf("wrong OTP error = %v, want invalid credentials", err)
		}
	}
	if err := store.Consume(ctx, phone, code); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("OTP after 5 failures error = %v, want invalid credentials", err)
	}
	if server.Exists("otp:"+phone) || server.Exists("otp:attempts:"+phone) {
		t.Fatal("exhausted OTP and attempt counter must be removed")
	}
	code, err = store.Issue(ctx, phone)
	if err != nil {
		t.Fatal(err)
	}
	if err := store.Consume(ctx, phone, code); err != nil {
		t.Fatalf("new code after exhausted attempts: %v", err)
	}
}

func TestOTPReissueResetsAttempts(t *testing.T) {
	server, client := newTestRedis(t)
	store := NewService(client)
	ctx := context.Background()
	phone := "+79990000004"
	if _, err := store.Issue(ctx, phone); err != nil {
		t.Fatal(err)
	}
	if err := store.Consume(ctx, phone, "wrong"); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatal(err)
	}
	server.FastForward(time.Minute)
	code, err := store.Issue(ctx, phone)
	if err != nil {
		t.Fatal(err)
	}
	if server.Exists("otp:attempts:" + phone) {
		t.Fatal("reissuing a code must clear previous failures")
	}
	if err := store.Consume(ctx, phone, code); err != nil {
		t.Fatal(err)
	}
}

func TestOTPAtomicIssueAndConsume(t *testing.T) {
	_, client := newTestRedis(t)
	store := NewService(client)
	ctx := context.Background()
	phone := "+79990000005"
	var issued atomic.Int32
	var code string
	var workers sync.WaitGroup
	for range 16 {
		workers.Go(func() {
			result, err := store.Issue(ctx, phone)
			if err == nil {
				issued.Add(1)
				code = result
			} else if !errors.Is(err, domain.ErrOTPRateLimited) {
				t.Errorf("parallel issue: %v", err)
			}
		})
	}
	workers.Wait()
	if got := issued.Load(); got != 1 {
		t.Fatalf("successful concurrent issues = %d, want 1", got)
	}
	var consumed atomic.Int32
	for range 16 {
		workers.Go(func() {
			if err := store.Consume(ctx, phone, code); err == nil {
				consumed.Add(1)
			} else if !errors.Is(err, domain.ErrInvalidCredentials) {
				t.Errorf("parallel consume: %v", err)
			}
		})
	}
	workers.Wait()
	if got := consumed.Load(); got != 1 {
		t.Fatalf("successful concurrent consumptions = %d, want 1", got)
	}
}

func TestOTPRevokeOnlyRemovesMatchingCode(t *testing.T) {
	server, client := newTestRedis(t)
	store := NewService(client)
	ctx := context.Background()
	phone := "+79990000006"
	code, err := store.Issue(ctx, phone)
	if err != nil {
		t.Fatal(err)
	}
	if err := store.Consume(ctx, phone, "wrong"); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatal(err)
	}
	if err := store.Revoke(ctx, phone, "stale-code"); err != nil {
		t.Fatal(err)
	}
	for _, key := range otpKeys(phone) {
		if !server.Exists(key) {
			t.Errorf("stale compensation removed %s", key)
		}
	}
	if err := store.Revoke(ctx, phone, code); err != nil {
		t.Fatal(err)
	}
	for _, key := range otpKeys(phone) {
		if server.Exists(key) {
			t.Errorf("notification compensation did not remove %s", key)
		}
	}
	if _, err := store.Issue(ctx, phone); err != nil {
		t.Fatalf("retry after failed notification: %v", err)
	}
}

func TestOTPStoreReturnsRedisErrors(t *testing.T) {
	_, client := newTestRedis(t)
	if err := client.Close(); err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	store := NewService(client)
	if _, err := store.Issue(ctx, "+79990000007"); err == nil {
		t.Error("Issue hid Redis failure")
	}
	if err := store.Consume(ctx, "+79990000007", "123456"); err == nil || errors.Is(err, domain.ErrInvalidCredentials) {
		t.Error("Consume hid Redis failure")
	}
	if err := store.Revoke(ctx, "+79990000007", "123456"); err == nil {
		t.Error("Revoke hid Redis failure")
	}
}
