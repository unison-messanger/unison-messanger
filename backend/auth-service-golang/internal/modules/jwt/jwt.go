// Package jwt issues the shared JWT format consumed by the gateway and Go services.
package jwt

import (
	"crypto/hmac"
	"crypto/sha256"
	"errors"
	"math"
	"strconv"
	"strings"
	"time"

	jwtlib "github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/auth"
	"github.com/unison-messanger/unison-messanger/backend/common-go/token"
)

type Manager struct {
	secret          []byte
	refreshSecret   []byte
	accessLifetime  time.Duration
	refreshLifetime time.Duration
	now             func() time.Time
}

var _ auth.Tokens = (*Manager)(nil)

type claims struct {
	UserID    string `json:"userId"`
	Phone     string `json:"phone"`
	TokenType string `json:"tokenType"`
	SessionID string `json:"sid,omitempty"`
	jwtlib.RegisteredClaims
}

func New(secret, accessExpiresIn, refreshExpiresIn string) (*Manager, error) {
	if strings.TrimSpace(secret) == "" {
		return nil, errors.New("JWT secret must not be empty")
	}
	accessLifetime, err := parseLifetime(accessExpiresIn)
	if err != nil {
		return nil, errors.New("JWT access lifetime must be at least one second")
	}
	refreshLifetime, err := parseLifetime(refreshExpiresIn)
	if err != nil {
		return nil, errors.New("JWT refresh lifetime must be at least one second")
	}
	// Existing services validate access JWTs with the shared base secret. Give
	// refresh JWTs a separate derived signing key so those validators cannot
	// accept them as long-lived access credentials even if they ignore tokenType.
	refreshKey := hmac.New(sha256.New, []byte(secret))
	refreshKey.Write([]byte("unison/auth/refresh/v1"))
	return &Manager{
		secret:          []byte(secret),
		refreshSecret:   refreshKey.Sum(nil),
		accessLifetime:  accessLifetime,
		refreshLifetime: refreshLifetime,
		now:             time.Now,
	}, nil
}

func (m *Manager) Issue(account domain.Account) (auth.TokenPair, error) {
	return m.IssueForSession(account, "")
}

func (m *Manager) IssueForSession(account domain.Account, sessionID string) (auth.TokenPair, error) {
	if strings.TrimSpace(account.ID) == "" || strings.TrimSpace(account.Phone) == "" {
		return auth.TokenPair{}, domain.ErrInvalidCredentials
	}
	now := m.now()
	accessToken, err := m.sign(account, "access", sessionID, now, m.accessLifetime)
	if err != nil {
		return auth.TokenPair{}, err
	}
	refreshToken, err := m.sign(account, "refresh", sessionID, now, m.refreshLifetime)
	if err != nil {
		return auth.TokenPair{}, err
	}
	return auth.TokenPair{AccessToken: accessToken, RefreshToken: refreshToken}, nil
}

func (m *Manager) VerifyAccess(raw string) (auth.TokenClaims, error) {
	return m.verify(raw, "access")
}

func (m *Manager) VerifyRefresh(raw string) (auth.TokenClaims, error) {
	return m.verify(raw, "refresh")
}

// VerifyForRevocation permits either current token kind and the legacy Nest
// format. Legacy access and refresh tokens share a key and have no kind claim;
// accepting them here only allows logout to revoke their gateway access.
func (m *Manager) VerifyForRevocation(raw string) (auth.TokenClaims, error) {
	value, err := m.verifyClaims(raw, m.secret)
	if err != nil {
		return m.VerifyRefresh(raw)
	}
	legacy := value.TokenType == "" && value.ID == ""
	access := value.TokenType == "access" && uuid.Validate(value.ID) == nil
	if !legacy && !access {
		return auth.TokenClaims{}, domain.ErrInvalidCredentials
	}
	return auth.TokenClaims{UserID: value.UserID, SessionID: value.SessionID, Phone: value.Phone, ExpiresAt: value.ExpiresAt.Time}, nil
}

func (m *Manager) sign(account domain.Account, kind, sessionID string, now time.Time, lifetime time.Duration) (string, error) {
	value := claims{
		UserID:    account.ID,
		Phone:     account.Phone,
		TokenType: kind,
		SessionID: sessionID,
		RegisteredClaims: jwtlib.RegisteredClaims{
			IssuedAt:  jwtlib.NewNumericDate(now),
			ExpiresAt: jwtlib.NewNumericDate(now.Add(lifetime)),
			ID:        uuid.NewString(),
		},
	}
	secret := m.secret
	if kind == "refresh" {
		secret = m.refreshSecret
	}
	raw, err := jwtlib.NewWithClaims(jwtlib.SigningMethodHS256, value).SignedString(secret)
	if err != nil {
		return "", errors.New("could not sign JWT")
	}
	return raw, nil
}

func (m *Manager) verify(raw, kind string) (auth.TokenClaims, error) {
	secret := m.secret
	if kind == "refresh" {
		secret = m.refreshSecret
	}
	value, err := m.verifyClaims(raw, secret)
	if err != nil {
		return auth.TokenClaims{}, domain.ErrInvalidCredentials
	}
	if value.TokenType != kind || uuid.Validate(value.ID) != nil {
		return auth.TokenClaims{}, domain.ErrInvalidCredentials
	}
	return auth.TokenClaims{UserID: value.UserID, SessionID: value.SessionID, Phone: value.Phone, ExpiresAt: value.ExpiresAt.Time}, nil
}

func (m *Manager) verifyClaims(raw string, secret []byte) (claims, error) {
	var value claims
	if err := token.Verify(raw, secret, &value, jwtlib.WithTimeFunc(m.now)); err != nil {
		return claims{}, domain.ErrInvalidCredentials
	}
	if strings.TrimSpace(value.UserID) == "" || strings.TrimSpace(value.Phone) == "" {
		return claims{}, domain.ErrInvalidCredentials
	}
	return value, nil
}

// Go durations use hours for days; the existing service configuration uses 7d.
func parseLifetime(raw string) (time.Duration, error) {
	raw = strings.TrimSpace(raw)
	var duration time.Duration
	var err error
	if strings.HasSuffix(raw, "d") {
		var days float64
		days, err = strconv.ParseFloat(strings.TrimSuffix(raw, "d"), 64)
		nanos := days * float64(24*time.Hour)
		if err != nil || math.IsNaN(nanos) || math.IsInf(nanos, 0) || nanos <= 0 || nanos >= float64(math.MaxInt64) {
			return 0, errors.New("invalid duration")
		}
		duration = time.Duration(nanos)
	} else {
		duration, err = time.ParseDuration(raw)
	}
	// JWT timestamps have whole-second precision. A shorter lifetime can round
	// down to the current second and produce a token that is already expired.
	if err != nil || duration < time.Second {
		return 0, errors.New("invalid duration")
	}
	return duration, nil
}
