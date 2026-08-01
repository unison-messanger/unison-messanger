package auth

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"
	"strings"

	"github.com/golang-jwt/jwt/v5"
	"github.com/redis/go-redis/v9"
)

type contextKey struct{}

type Claims struct {
	UserID string `json:"userId"`
	Phone  string `json:"phone"`
	jwt.RegisteredClaims
}

type Authenticator struct {
	secret []byte
	redis  *redis.Client
}

func New(secret string, redisClient *redis.Client) *Authenticator {
	return &Authenticator{secret: []byte(secret), redis: redisClient}
}

func (a *Authenticator) Verify(ctx context.Context, rawToken string) (Claims, error) {
	var claims Claims
	token, err := jwt.ParseWithClaims(
		rawToken,
		&claims,
		func(token *jwt.Token) (any, error) {
			if token.Method.Alg() != jwt.SigningMethodHS256.Alg() {
				return nil, errors.New("unexpected JWT signing algorithm")
			}
			return a.secret, nil
		},
		jwt.WithExpirationRequired(),
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
	)
	if err != nil || !token.Valid || claims.UserID == "" {
		return Claims{}, errors.New("invalid access token")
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
		token := bearerToken(r.Header.Get("Authorization"))
		if token == "" {
			http.Error(w, `{"error":"authorization required"}`, http.StatusUnauthorized)
			return
		}
		claims, err := a.Verify(r.Context(), token)
		if err != nil {
			http.Error(w, `{"error":"invalid access token"}`, http.StatusUnauthorized)
			return
		}
		next.ServeHTTP(w, r.WithContext(WithClaims(r.Context(), claims)))
	})
}

func TokenFromWebSocketRequest(r *http.Request) string {
	if token := bearerToken(r.Header.Get("Authorization")); token != "" {
		return token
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

func bearerToken(value string) string {
	const prefix = "Bearer "
	if !strings.HasPrefix(value, prefix) {
		return ""
	}
	return strings.TrimSpace(strings.TrimPrefix(value, prefix))
}
