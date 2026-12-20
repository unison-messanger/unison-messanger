package grpcserver

import (
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"testing"
	"time"

	jwtlib "github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	amqp "github.com/rabbitmq/amqp091-go"
	goredis "github.com/redis/go-redis/v9"
	rmq "github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/infrastructure/messaging"
	postgres "github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/infrastructure/postgres"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/auth"
	authjwt "github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/jwt"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/otp"
	authv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/auth/v1"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

// The account table is connection-local; notifications go to an isolated queue.
// No real accounts are written and no SMS consumer receives the test OTP.
func TestAuthFlowIntegration(t *testing.T) {
	databaseURL, redisAddr, rabbitURL := os.Getenv("AUTH_TEST_DATABASE_URL"), os.Getenv("AUTH_TEST_REDIS_ADDR"), os.Getenv("RMQ_TEST_URL")
	if databaseURL == "" || redisAddr == "" || rabbitURL == "" {
		t.Skip("set AUTH_TEST_DATABASE_URL, AUTH_TEST_REDIS_ADDR and RMQ_TEST_URL for the complete auth flow")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	database, err := pgx.Connect(ctx, databaseURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = database.Close(context.Background()) })
	_, err = database.Exec(ctx, `CREATE TEMP TABLE accounts (
		id TEXT PRIMARY KEY, region TEXT NOT NULL,
		phone TEXT NOT NULL CONSTRAINT accounts_phone_key UNIQUE,
		is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
		blocked_at TIMESTAMPTZ,
		created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at TIMESTAMP(3) NOT NULL
	)`)
	if err != nil {
		t.Fatal(err)
	}
	id := uuid.New()
	phone := fmt.Sprintf("+799%08d", binary.BigEndian.Uint32(id[:4])%100_000_000)
	cache := goredis.NewClient(&goredis.Options{
		Addr: redisAddr, Username: os.Getenv("AUTH_TEST_REDIS_USER"), Password: os.Getenv("AUTH_TEST_REDIS_PASSWORD"),
	})
	if err := cache.Ping(ctx).Err(); err != nil {
		_ = cache.Close()
		t.Fatal(err)
	}
	var issuedTokens []string
	t.Cleanup(func() {
		cleanupCtx, stop := context.WithTimeout(context.Background(), 5*time.Second)
		defer stop()
		keys := []string{"otp:" + phone, "otp:cooldown:" + phone, "otp:attempts:" + phone}
		for _, raw := range issuedTokens {
			hash := sha256.Sum256([]byte(raw))
			keys = append(keys, "jwt:blacklist:"+hex.EncodeToString(hash[:]))
		}
		if err := cache.Del(cleanupCtx, keys...).Err(); err != nil {
			t.Errorf("remove test Redis keys: %v", err)
		}
		_ = cache.Close()
	})
	broker, err := amqp.Dial(rabbitURL)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = broker.Close() })
	channel, err := broker.Channel()
	if err != nil {
		t.Fatal(err)
	}
	queueName := "auth.test." + uuid.NewString()
	t.Cleanup(func() {
		if _, err := channel.QueueDelete(queueName, false, false, false); err != nil {
			t.Errorf("remove test queue: %v", err)
		}
		_ = channel.Close()
	})
	notifier, err := rmq.NewRMQClient(ctx, rabbitURL, queueName)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = notifier.Close() })
	tokens, err := authjwt.New("auth-integration-secret", "15m", "7d")
	if err != nil {
		t.Fatal(err)
	}
	sessions := auth.NewTokenBlacklist(cache)
	service := auth.New(postgres.NewAccountRepository(database), auth.Dependencies{
		OTP: otp.NewService(cache), Tokens: tokens, Sessions: sessions, Notifier: notifier,
	})
	server, err := NewGRPCServer("127.0.0.1:0", service)
	if err != nil {
		t.Fatal(err)
	}
	serveErr := make(chan error, 1)
	go func() { serveErr <- server.Start() }()
	t.Cleanup(func() {
		stopCtx, stop := context.WithTimeout(context.Background(), 5*time.Second)
		defer stop()
		if err := server.Stop(stopCtx); err != nil {
			t.Errorf("stop gRPC: %v", err)
		}
		awaitServe(t, serveErr)
	})
	client := newTestClient(t, server.listener.Addr().String())
	if _, err := client.SendOtp(ctx, &authv1.SendOtpRequest{}); status.Code(err) != codes.InvalidArgument {
		t.Fatalf("empty request: got %v, want InvalidArgument", err)
	}
	if response, err := client.SendOtp(ctx, &authv1.SendOtpRequest{Region: "RU", Phone: phone}); err != nil || !response.GetOk() {
		t.Fatalf("SendOtp failed: %v", err)
	}
	if _, err := client.SendOtp(ctx, &authv1.SendOtpRequest{Region: "RU", Phone: phone}); status.Code(err) != codes.ResourceExhausted {
		t.Fatalf("cooldown: got %v, want ResourceExhausted", err)
	}
	message, ok, err := channel.Get(queueName, true)
	if err != nil || !ok {
		t.Fatalf("OTP event was not published: %v", err)
	}
	var event struct {
		Pattern string `json:"pattern"`
		Data    struct {
			Phone string `json:"phone"`
			Code  string `json:"code"`
		} `json:"data"`
	}
	if json.Unmarshal(message.Body, &event) != nil || event.Pattern != "auth.otp.requested" || event.Data.Phone != phone || len(event.Data.Code) != 6 {
		t.Fatal("invalid notification event envelope")
	}
	wrongCode := "000000"
	if wrongCode == event.Data.Code {
		wrongCode = "000001"
	}
	if _, err := client.VerifyOtp(ctx, &authv1.VerifyOtpRequest{Phone: phone, Code: wrongCode}); status.Code(err) != codes.Unauthenticated {
		t.Fatalf("wrong OTP: got %v, want Unauthenticated", err)
	}
	pair, err := client.VerifyOtp(ctx, &authv1.VerifyOtpRequest{Phone: phone, Code: event.Data.Code})
	if err != nil {
		t.Fatalf("VerifyOtp failed: %v", err)
	}
	issuedTokens = append(issuedTokens, pair.AccessToken, pair.RefreshToken)
	claims, err := tokens.VerifyAccess(pair.AccessToken)
	if err != nil || uuid.Validate(claims.UserID) != nil || claims.Phone != phone {
		t.Fatal("invalid issued access token identity")
	}
	var verified bool
	if err := database.QueryRow(ctx, "SELECT is_phone_verified FROM accounts WHERE id=$1", claims.UserID).Scan(&verified); err != nil || !verified {
		t.Fatalf("phone was not verified in PostgreSQL: %v", err)
	}
	if _, err := client.VerifyOtp(ctx, &authv1.VerifyOtpRequest{Phone: phone, Code: event.Data.Code}); status.Code(err) != codes.Unauthenticated {
		t.Fatalf("OTP replay: got %v, want Unauthenticated", err)
	}
	if _, err := client.Refresh(ctx, &authv1.RefreshRequest{RefreshToken: pair.AccessToken}); status.Code(err) != codes.Unauthenticated {
		t.Fatalf("access token used for refresh: got %v, want Unauthenticated", err)
	}
	rotated, err := client.Refresh(ctx, &authv1.RefreshRequest{RefreshToken: pair.RefreshToken})
	if err != nil {
		t.Fatalf("Refresh failed: %v", err)
	}
	issuedTokens = append(issuedTokens, rotated.AccessToken, rotated.RefreshToken)
	if rotated.RefreshToken == pair.RefreshToken {
		t.Fatal("refresh token did not rotate")
	}
	if _, err := client.Refresh(ctx, &authv1.RefreshRequest{RefreshToken: pair.RefreshToken}); status.Code(err) != codes.Unauthenticated {
		t.Fatalf("refresh replay: got %v, want Unauthenticated", err)
	}
	if response, err := client.Logout(ctx, &authv1.LogoutRequest{AccessToken: rotated.AccessToken, RefreshToken: rotated.RefreshToken}); err != nil || !response.GetOk() {
		t.Fatalf("Logout failed: %v", err)
	}
	if revoked, err := sessions.IsRevoked(ctx, rotated.AccessToken); err != nil || !revoked {
		t.Fatalf("access token not revoked: %v", err)
	}
	if _, err := client.Refresh(ctx, &authv1.RefreshRequest{RefreshToken: rotated.RefreshToken}); status.Code(err) != codes.Unauthenticated {
		t.Fatalf("logged out refresh: got %v, want Unauthenticated", err)
	}
	if _, err := client.Refresh(ctx, &authv1.RefreshRequest{}); status.Code(err) != codes.Unauthenticated {
		t.Fatalf("missing refresh: got %v, want Unauthenticated", err)
	}
	// Nest signed both token kinds with the base key and omitted tokenType/jti.
	// They remain valid at existing gateways, so logout must revoke both fields.
	legacy := make([]string, 0, 2)
	for _, lifetime := range []time.Duration{15 * time.Minute, 7 * 24 * time.Hour} {
		raw, err := jwtlib.NewWithClaims(jwtlib.SigningMethodHS256, jwtlib.MapClaims{
			"userId": claims.UserID, "phone": phone,
			"iat": time.Now().Unix(), "exp": time.Now().Add(lifetime).Unix(),
		}).SignedString([]byte("auth-integration-secret"))
		if err != nil {
			t.Fatal(err)
		}
		legacy = append(legacy, raw)
		issuedTokens = append(issuedTokens, raw)
	}
	if _, err := client.Refresh(ctx, &authv1.RefreshRequest{RefreshToken: legacy[1]}); status.Code(err) != codes.Unauthenticated {
		t.Fatalf("legacy refresh must require a new login: %v", err)
	}
	if _, err := client.Logout(ctx, &authv1.LogoutRequest{AccessToken: legacy[0], RefreshToken: legacy[1]}); err != nil {
		t.Fatalf("legacy logout failed: %v", err)
	}
	for _, raw := range legacy {
		if revoked, err := sessions.IsRevoked(ctx, raw); err != nil || !revoked {
			t.Fatalf("legacy token not revoked: %v", err)
		}
	}
}
