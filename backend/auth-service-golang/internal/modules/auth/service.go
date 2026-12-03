package auth

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
)

var ErrInvalidInput = errors.New("invalid account input")

type CreateAccountInput struct {
	Region string
	Phone  string
}

type Service struct {
	accounts AccountRepository
	deps     Dependencies
}

func New(accounts AccountRepository, deps Dependencies) *Service {
	return &Service{accounts: accounts, deps: deps}
}

func (s *Service) CreateAccount(ctx context.Context, input CreateAccountInput) (*domain.Account, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	region, phone := strings.TrimSpace(input.Region), strings.TrimSpace(input.Phone)
	if region == "" {
		return nil, fmt.Errorf("%w: region is required", ErrInvalidInput)
	}
	if phone == "" {
		return nil, fmt.Errorf("%w: phone is required", ErrInvalidInput)
	}

	now := time.Now().UTC()
	account, err := s.accounts.Create(ctx, domain.Account{
		ID:              uuid.NewString(),
		Region:          region,
		Phone:           phone,
		IsPhoneVerified: false,
		CreatedAt:       now,
		UpdatedAt:       now,
	})
	if err != nil {
		return nil, fmt.Errorf("create account: %w", err)
	}
	return account, nil
}

func (s *Service) SendOTP(ctx context.Context, region, phone string) error {
	region, phone = strings.ToUpper(strings.TrimSpace(region)), strings.TrimSpace(phone)
	if !validRegion(region) || !validPhone(phone) {
		return fmt.Errorf("%w: use a two-letter region and an international phone number", ErrInvalidInput)
	}
	_, err := s.accounts.FindByPhone(ctx, phone)
	if errors.Is(err, domain.ErrAccountNotFound) {
		_, err = s.CreateAccount(ctx, CreateAccountInput{Region: region, Phone: phone})
		// Concurrent requests can both observe that the account does not exist.
		if errors.Is(err, domain.ErrAccountAlreadyExists) {
			_, err = s.accounts.FindByPhone(ctx, phone)
		}
	}
	if err != nil {
		return fmt.Errorf("find or create account: %w", err)
	}
	code, err := s.deps.OTP.Issue(ctx, phone)
	if err != nil {
		return err
	}
	if err := s.deps.Notifier.SendOTP(ctx, phone, code); err != nil {
		// A canceled request must still release its unsent OTP and cooldown.
		cleanupCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		cleanupErr := s.deps.OTP.Revoke(cleanupCtx, phone, code)
		return fmt.Errorf("send OTP notification: %w", errors.Join(err, cleanupErr))
	}

	return nil
}

func (s *Service) VerifyOTP(ctx context.Context, phone, code string) (TokenPair, error) {
	return s.VerifyLogin(ctx, phone, code, "", "", "")
}

func (s *Service) VerifyLogin(ctx context.Context, phone, code, challenge, secondFactorCode, userAgent string) (TokenPair, error) {
	if challenge != "" {
		return s.verifySecondFactor(ctx, challenge, secondFactorCode, userAgent)
	}
	if secondFactorCode != "" {
		return TokenPair{}, ErrInvalidInput
	}
	phone, code = strings.TrimSpace(phone), strings.TrimSpace(code)
	if !validPhone(phone) || len(code) != 6 || !digits(code) {
		return TokenPair{}, fmt.Errorf("%w: phone and a six-digit code are required", ErrInvalidInput)
	}
	account, err := s.accounts.FindByPhone(ctx, phone)
	if errors.Is(err, domain.ErrAccountNotFound) {
		return TokenPair{}, domain.ErrInvalidCredentials
	}
	if err != nil {
		return TokenPair{}, err
	}
	if err := s.deps.OTP.Consume(ctx, phone, code); err != nil {
		return TokenPair{}, err
	}
	if !account.IsPhoneVerified {
		account, err = s.accounts.VerifyPhone(ctx, phone)
		if err != nil {
			return TokenPair{}, err
		}
	}
	if s.deps.SecondFactors != nil {
		enabled, err := s.deps.SecondFactors.Status(ctx, account.ID)
		if err != nil {
			return TokenPair{}, err
		}
		if enabled {
			challenge, err := s.deps.SecondFactors.IssueChallenge(ctx, account.Phone)
			return TokenPair{Challenge: challenge}, err
		}
	}
	return s.issueSession(ctx, *account, userAgent)
}

func (s *Service) verifySecondFactor(ctx context.Context, challenge, code, userAgent string) (TokenPair, error) {
	if s.deps.SecondFactors == nil || (len(code) != 6 && len(code) != 16) {
		return TokenPair{}, domain.ErrInvalidCredentials
	}
	phone, err := s.deps.SecondFactors.ChallengePhone(ctx, challenge)
	if err != nil {
		return TokenPair{}, err
	}
	account, err := s.accounts.FindByPhone(ctx, phone)
	if errors.Is(err, domain.ErrAccountNotFound) {
		return TokenPair{}, domain.ErrInvalidCredentials
	}
	if err != nil {
		return TokenPair{}, err
	}
	if err := s.deps.SecondFactors.Consume(ctx, account.ID, code); err != nil {
		return TokenPair{}, err
	}
	if err := s.deps.SecondFactors.CompleteChallenge(ctx, challenge); err != nil {
		return TokenPair{}, err
	}
	return s.issueSession(ctx, *account, userAgent)
}

func (s *Service) ManageSecondFactor(ctx context.Context, raw, action, code string) (SecondFactorResult, error) {
	claims, err := s.authenticatedAccount(ctx, raw)
	if err != nil {
		return SecondFactorResult{}, err
	}
	if s.deps.SecondFactors == nil {
		return SecondFactorResult{}, ErrSecondFactorState
	}
	return s.deps.SecondFactors.Manage(ctx, claims.UserID, action, code)
}

func (s *Service) authenticatedAccount(ctx context.Context, raw string) (TokenClaims, error) {
	verifier, ok := s.deps.Tokens.(interface {
		VerifyAccess(string) (TokenClaims, error)
	})
	if !ok {
		return TokenClaims{}, ErrSecondFactorState
	}
	claims, err := verifier.VerifyAccess(raw)
	if err != nil {
		return TokenClaims{}, err
	}
	revoked, err := s.deps.Sessions.IsRevoked(ctx, raw)
	if err != nil {
		return TokenClaims{}, err
	}
	if revoked {
		return TokenClaims{}, domain.ErrInvalidCredentials
	}
	account, err := s.accounts.FindByPhone(ctx, claims.Phone)
	if errors.Is(err, domain.ErrAccountNotFound) {
		return TokenClaims{}, domain.ErrInvalidCredentials
	}
	if err != nil {
		return TokenClaims{}, err
	}
	if account.ID != claims.UserID {
		return TokenClaims{}, domain.ErrInvalidCredentials
	}
	return claims, nil
}

func (s *Service) Refresh(ctx context.Context, raw string) (TokenPair, error) {
	if strings.TrimSpace(raw) == "" {
		return TokenPair{}, domain.ErrInvalidCredentials
	}
	claims, err := s.deps.Tokens.VerifyRefresh(raw)
	if err != nil {
		return TokenPair{}, err
	}
	account, err := s.accounts.FindByPhone(ctx, claims.Phone)
	if errors.Is(err, domain.ErrAccountNotFound) {
		return TokenPair{}, domain.ErrInvalidCredentials
	}
	if err != nil {
		return TokenPair{}, err
	}
	if account.ID != claims.UserID || !account.IsPhoneVerified {
		return TokenPair{}, domain.ErrInvalidCredentials
	}
	store, tracksDevices := s.deps.Sessions.(*TokenBlacklist)
	issuer, issuesDevices := s.deps.Tokens.(sessionTokenIssuer)
	if tracksDevices && issuesDevices {
		return s.rotateDeviceSession(ctx, *account, claims, raw, store, issuer)
	}
	if claims.SessionID != "" {
		return TokenPair{}, domain.ErrInvalidCredentials
	}
	pair, err := s.deps.Tokens.Issue(*account)
	if err != nil {
		return TokenPair{}, err
	}
	// Consuming and revoking the old refresh token is one atomic operation.
	consumed, err := s.deps.Sessions.ConsumeRefresh(ctx, raw, claims.ExpiresAt)
	if err != nil {
		return TokenPair{}, err
	}
	if !consumed {
		return TokenPair{}, domain.ErrInvalidCredentials
	}
	return pair, nil
}

func (s *Service) Logout(ctx context.Context, access, refresh string) error {
	var result error
	for index, raw := range []string{access, refresh} {
		if raw == "" {
			continue
		}
		claims, err := s.deps.Tokens.VerifyForRevocation(raw)
		// Logout is idempotent, including already expired or invalid tokens.
		if errors.Is(err, domain.ErrInvalidCredentials) {
			continue
		}
		if err == nil {
			err = s.deps.Sessions.Revoke(ctx, raw, claims.ExpiresAt)
			if store, ok := s.deps.Sessions.(*TokenBlacklist); ok && claims.SessionID != "" {
				if index == 0 {
					if _, refreshErr := s.deps.Tokens.VerifyRefresh(raw); refreshErr != nil {
						err = errors.Join(err, store.revokeDeviceSession(ctx, claims.UserID, claims.SessionID))
					}
				} else {
					err = errors.Join(err, store.revokeSessionWithRefresh(ctx, claims, raw))
				}
			}
		}
		// Attempt both revocations even if one fails, as in the Nest service.
		result = errors.Join(result, err)
	}
	return result
}

func validRegion(region string) bool {
	return len(region) == 2 && region[0] >= 'A' && region[0] <= 'Z' && region[1] >= 'A' && region[1] <= 'Z'
}

func validPhone(phone string) bool {
	return len(phone) >= 3 && len(phone) <= 16 && phone[0] == '+' && phone[1] >= '1' && phone[1] <= '9' && digits(phone[1:])
}

func digits(value string) bool {
	for _, char := range value {
		if char < '0' || char > '9' {
			return false
		}
	}
	return value != ""
}
