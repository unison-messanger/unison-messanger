package auth

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/redis/go-redis/v9"
	"github.com/unison-messanger/unison-messanger/backend/common-go/token"
)

type contextKey struct{}

type Claims struct {
	UserID string `json:"userId"`
	Phone  string `json:"phone"`
	jwt.RegisteredClaims
}

type AccessChecker func(context.Context, string) (string, error)

type Authenticator struct {
	secret      []byte
	redis       *redis.Client
	checkAccess AccessChecker
}

func New(secret string, redisClient *redis.Client) *Authenticator {
	return &Authenticator{secret: []byte(secret), redis: redisClient}
}

func (a *Authenticator) WithAccountAccess(check AccessChecker) *Authenticator {
	a.checkAccess = check
	return a
}

func (a *Authenticator) Verify(ctx context.Context, rawToken string) (Claims, error) {
	var claims Claims
	if err := token.Verify(rawToken, a.secret, &claims); err != nil || claims.UserID == "" {
		return Claims{}, errors.New("invalid access token")
	}

	if a.checkAccess != nil {
		checkCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
		defer cancel()
		userID, err := a.checkAccess(checkCtx, rawToken)
		if err != nil || userID != claims.UserID {
			return Claims{}, errors.New("account access denied")
		}
		return claims, nil
	}

	hash := sha256.Sum256([]byte(rawToken))
	key := "jwt:blacklist:" + hex.EncodeToString(hash[:])
	revoked, err := a.redis.Exists(ctx, key).Result()
	if err != nil {
		return Claims{}, errors.New("cannot verify token revocation")
	}
	if revoked > 0 {
		return Claims{}, errors.New("access token has been revoked")
	}
	return claims, nil
}

func (a *Authenticator) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rawToken := token.Bearer(r.Header.Get("Authorization"))
		if rawToken == "" {
			http.Error(w, `{"error":"authorization required"}`, http.StatusUnauthorized)
			return
		}
		claims, err := a.Verify(r.Context(), rawToken)
		if err != nil {
			http.Error(w, `{"error":"invalid access token"}`, http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r.WithContext(WithClaims(r.Context(), claims)))
	})
}

func TokenFromWebSocketRequest(r *http.Request) string {
	if rawToken := token.Bearer(r.Header.Get("Authorization")); rawToken != "" {
		return rawToken
	}
	protocols := strings.Split(r.Header.Get("Sec-WebSocket-Protocol"), ",")
	if len(protocols) == 2 && strings.TrimSpace(protocols[0]) == "bearer" {
		return strings.TrimSpace(protocols[1])
	}
	// Browser clients cannot set Authorization. Query support is retained for
	// compatibility, but Sec-WebSocket-Protocol should be preferred.
	return r.URL.Query().Get("token")
}

func WithClaims(ctx context.Context, claims Claims) context.Context {
	return context.WithValue(ctx, contextKey{}, claims)
}

func UserID(ctx context.Context) string {
	claims, _ := ctx.Value(contextKey{}).(Claims)
	return claims.UserID
}
