package domain

import (
	"errors"
	"fmt"
	"time"
)

// OTPRateLimitError preserves the remaining cooldown for transport adapters.
type OTPRateLimitError struct {
	RetryAfter time.Duration
}

func (e *OTPRateLimitError) Error() string {
	return fmt.Sprintf("%s. Retry after %d seconds", ErrOTPRateLimited, int(e.RetryAfter/time.Second))
}

func (e *OTPRateLimitError) Unwrap() error { return ErrOTPRateLimited }

var (
	ErrAccountAlreadyExists = errors.New("account with this phone already exists")
	ErrAccountNotFound      = errors.New("account not found")
	ErrInvalidCredentials   = errors.New("invalid or expired credentials")
	ErrOTPRateLimited       = errors.New("OTP can be requested once per minute")
)

type Account struct {
	ID              string
	Region          string
	Phone           string
	IsPhoneVerified bool
	CreatedAt       time.Time
	UpdatedAt       time.Time
}
