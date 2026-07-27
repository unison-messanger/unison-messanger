package auth

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/golang-jwt/jwt/v5"
	"github.com/redis/go-redis/v9"
)

func TestVerifyValidAndRevokedToken(t *testing.T) {
	server := miniredis.RunT(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })

	const secret = "test-secret"
	authenticator := New(secret, client)
	rawToken, err := jwt.NewWithClaims(jwt.SigningMethodHS256, Claims{
		UserID: "f50d459a-0553-427d-88f6-330033cd3b1e",
		Phone:  "+10000000000",
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
	}).SignedString([]byte(secret))
	if err != nil {
		t.Fatal(err)
	}

	claims, err := authenticator.Verify(context.Background(), rawToken)
	if err != nil {
		t.Fatalf("verify valid token: %v", err)
	}
	if claims.UserID != "f50d459a-0553-427d-88f6-330033cd3b1e" {
		t.Fatalf("unexpected user id: %s", claims.UserID)
	}

	hash := sha256.Sum256([]byte(rawToken))
	server.Set("jwt:blacklist:"+hex.EncodeToString(hash[:]), "1")
	if _, err := authenticator.Verify(context.Background(), rawToken); err == nil {
		t.Fatal("expected revoked token to be rejected")
	}
}

func TestVerifyRejectsWrongSigningAlgorithm(t *testing.T) {
	server := miniredis.RunT(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr()})
	t.Cleanup(func() { _ = client.Close() })

	rawToken, err := jwt.NewWithClaims(jwt.SigningMethodHS384, Claims{
		UserID: "f50d459a-0553-427d-88f6-330033cd3b1e",
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour)),
		},
	}).SignedString([]byte("test-secret"))
	if err != nil {
		t.Fatal(err)
	}

	if _, err := New("test-secret", client).Verify(context.Background(), rawToken); err == nil {
		t.Fatal("expected non-HS256 token to be rejected")
	}
}

