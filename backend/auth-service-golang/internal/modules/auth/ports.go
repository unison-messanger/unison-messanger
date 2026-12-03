package auth

import (
	"context"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
)

// AccountRepository describes the persistence needed by this service.
// Implementations depend on the domain model; the service does not depend on SQL.
type AccountRepository interface {
	Create(ctx context.Context, account domain.Account) (*domain.Account, error)
	FindByPhone(ctx context.Context, phone string) (*domain.Account, error)
	VerifyPhone(ctx context.Context, phone string) (*domain.Account, error)
}

type OTPStore interface {
	Issue(ctx context.Context, phone string) (string, error)
	Consume(ctx context.Context, phone, code string) error
	Revoke(ctx context.Context, phone, code string) error
}

type TokenPair struct {
	AccessToken  string
	RefreshToken string
	Challenge    string
}

type TokenClaims struct {
	UserID    string
	SessionID string
	Phone     string
	ExpiresAt time.Time
}

type Tokens interface {
	Issue(account domain.Account) (TokenPair, error)
	VerifyForRevocation(raw string) (TokenClaims, error)
	VerifyRefresh(raw string) (TokenClaims, error)
}

type SessionStore interface {
	IsRevoked(ctx context.Context, raw string) (bool, error)
	Revoke(ctx context.Context, raw string, expiresAt time.Time) error
	ConsumeRefresh(ctx context.Context, raw string, expiresAt time.Time) (bool, error)
}

type OTPNotifier interface {
	SendOTP(ctx context.Context, phone, code string) error
}

type Dependencies struct {
	OTP           OTPStore
	Tokens        Tokens
	Sessions      SessionStore
	Notifier      OTPNotifier
	SecondFactors SecondFactors
}
