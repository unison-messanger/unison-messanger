package auth

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"testing"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
)

type flowAccounts struct {
	create func(context.Context, domain.Account) (*domain.Account, error)
	find   func(context.Context, string) (*domain.Account, error)
	verify func(context.Context, string) (*domain.Account, error)
}

func (s *flowAccounts) Create(ctx context.Context, account domain.Account) (*domain.Account, error) {
	return s.create(ctx, account)
}

func (s *flowAccounts) FindByPhone(ctx context.Context, phone string) (*domain.Account, error) {
	return s.find(ctx, phone)
}

func (s *flowAccounts) VerifyPhone(ctx context.Context, phone string) (*domain.Account, error) {
	return s.verify(ctx, phone)
}

type flowOTP struct {
	issue   func(context.Context, string) (string, error)
	consume func(context.Context, string, string) error
	revoke  func(context.Context, string, string) error
}

func (s *flowOTP) Issue(ctx context.Context, phone string) (string, error) {
	return s.issue(ctx, phone)
}

func (s *flowOTP) Consume(ctx context.Context, phone, code string) error {
	return s.consume(ctx, phone, code)
}

func (s *flowOTP) Revoke(ctx context.Context, phone, code string) error {
	return s.revoke(ctx, phone, code)
}

type flowTokens struct {
	issue   func(domain.Account) (TokenPair, error)
	access  func(string) (TokenClaims, error)
	refresh func(string) (TokenClaims, error)
}

func (s *flowTokens) Issue(account domain.Account) (TokenPair, error) { return s.issue(account) }
func (s *flowTokens) VerifyRefresh(raw string) (TokenClaims, error)   { return s.refresh(raw) }

func (s *flowTokens) VerifyForRevocation(raw string) (TokenClaims, error) {
	if raw == "refresh" {
		return s.refresh(raw)
	}
	return s.access(raw)
}

type flowSessions struct {
	isRevoked func(context.Context, string) (bool, error)
	revoke    func(context.Context, string, time.Time) error
	consume   func(context.Context, string, time.Time) (bool, error)
}

func (s *flowSessions) IsRevoked(ctx context.Context, raw string) (bool, error) {
	return s.isRevoked(ctx, raw)
}

func (s *flowSessions) Revoke(ctx context.Context, raw string, expiry time.Time) error {
	return s.revoke(ctx, raw, expiry)
}

func (s *flowSessions) ConsumeRefresh(ctx context.Context, raw string, expiry time.Time) (bool, error) {
	return s.consume(ctx, raw, expiry)
}

type flowNotifier func(context.Context, string, string) error

func (f flowNotifier) SendOTP(ctx context.Context, phone, code string) error {
	return f(ctx, phone, code)
}

type flowFixture struct {
	t        *testing.T
	account  domain.Account
	pair     TokenPair
	claims   TokenClaims
	accounts *flowAccounts
	otp      *flowOTP
	tokens   *flowTokens
	sessions *flowSessions
	notifier flowNotifier
	events   []string
}

func newFlow(t *testing.T) *flowFixture {
	t.Helper()
	f := &flowFixture{
		t: t, account: domain.Account{ID: "account-id", Region: "RU", Phone: "+79990000000", IsPhoneVerified: true},
		pair: TokenPair{AccessToken: "new-access", RefreshToken: "new-refresh"},
	}
	f.claims = TokenClaims{UserID: f.account.ID, Phone: f.account.Phone, ExpiresAt: time.Date(2026, 10, 21, 12, 0, 0, 0, time.UTC)}
	f.accounts = &flowAccounts{
		create: func(_ context.Context, account domain.Account) (*domain.Account, error) {
			f.events = append(f.events, "create")
			return &account, nil
		},
		find: func(_ context.Context, phone string) (*domain.Account, error) {
			f.events = append(f.events, "find")
			if phone != f.account.Phone {
				t.Fatalf("lookup phone = %q, want %q", phone, f.account.Phone)
			}
			account := f.account
			return &account, nil
		},
		verify: func(_ context.Context, phone string) (*domain.Account, error) {
			f.events = append(f.events, "verify-phone")
			if phone != f.account.Phone {
				t.Fatalf("verified phone = %q, want %q", phone, f.account.Phone)
			}
			account := f.account
			account.IsPhoneVerified = true
			return &account, nil
		},
	}
	f.otp = &flowOTP{
		issue: func(_ context.Context, phone string) (string, error) {
			f.events = append(f.events, "issue-otp")
			if phone != f.account.Phone {
				t.Fatalf("OTP phone = %q, want %q", phone, f.account.Phone)
			}
			return "012345", nil
		},
		consume: func(_ context.Context, phone, code string) error {
			f.events = append(f.events, "consume-otp")
			if phone != f.account.Phone || code != "012345" {
				t.Fatalf("consumed credentials = (%q, %q)", phone, code)
			}
			return nil
		},
		revoke: func(context.Context, string, string) error {
			f.events = append(f.events, "revoke-otp")
			return nil
		},
	}
	f.tokens = &flowTokens{
		issue: func(account domain.Account) (TokenPair, error) {
			f.events = append(f.events, "issue-tokens")
			if account.ID != f.account.ID || account.Phone != f.account.Phone || !account.IsPhoneVerified {
				t.Fatalf("tokens issued for unexpected account: %#v", account)
			}
			return f.pair, nil
		},
		access: func(raw string) (TokenClaims, error) {
			f.events = append(f.events, "verify-access")
			if raw != "access" {
				t.Fatalf("access token = %q", raw)
			}
			return f.claims, nil
		},
		refresh: func(raw string) (TokenClaims, error) {
			f.events = append(f.events, "verify-refresh")
			if raw != "refresh" {
				t.Fatalf("refresh token = %q", raw)
			}
			return f.claims, nil
		},
	}
	f.sessions = &flowSessions{
		isRevoked: func(context.Context, string) (bool, error) {
			f.events = append(f.events, "is-revoked")
			return false, nil
		},
		revoke: func(_ context.Context, raw string, expiry time.Time) error {
			f.events = append(f.events, "revoke-"+raw)
			if !expiry.Equal(f.claims.ExpiresAt) {
				t.Fatalf("revocation expiry = %v, want %v", expiry, f.claims.ExpiresAt)
			}
			return nil
		},
		consume: func(_ context.Context, raw string, expiry time.Time) (bool, error) {
			f.events = append(f.events, "consume-refresh")
			if raw != "refresh" || !expiry.Equal(f.claims.ExpiresAt) {
				t.Fatalf("refresh consumption = (%q, %v)", raw, expiry)
			}
			return true, nil
		},
	}
	f.notifier = func(_ context.Context, phone, code string) error {
		f.events = append(f.events, "notify")
		if phone != f.account.Phone || code != "012345" {
			t.Fatalf("notified credentials = (%q, %q)", phone, code)
		}
		return nil
	}
	return f
}

func (f *flowFixture) service() *Service {
	return New(f.accounts, Dependencies{OTP: f.otp, Tokens: f.tokens, Sessions: f.sessions, Notifier: f.notifier})
}

func (f *flowFixture) assertEvents(want ...string) {
	f.t.Helper()
	if !reflect.DeepEqual(f.events, want) {
		f.t.Fatalf("dependency calls = %v, want %v", f.events, want)
	}
}

func TestSendOTPHandlesConcurrentAccountCreation(t *testing.T) {
	f := newFlow(t)
	find := f.accounts.find
	lookups := 0
	f.accounts.find = func(ctx context.Context, phone string) (*domain.Account, error) {
		lookups++
		if lookups == 1 {
			f.events = append(f.events, "find")
			return nil, fmt.Errorf("lookup: %w", domain.ErrAccountNotFound)
		}
		return find(ctx, phone)
	}
	f.accounts.create = func(_ context.Context, account domain.Account) (*domain.Account, error) {
		f.events = append(f.events, "create")
		if account.Region != "RU" || account.Phone != f.account.Phone || account.IsPhoneVerified {
			t.Fatalf("created account = %#v", account)
		}
		return nil, fmt.Errorf("concurrent insert: %w", domain.ErrAccountAlreadyExists)
	}
	if err := f.service().SendOTP(context.Background(), " ru ", " "+f.account.Phone+" "); err != nil {
		t.Fatal(err)
	}
	f.assertEvents("find", "create", "find", "issue-otp", "notify")
}

func TestAuthRejectsInvalidInputBeforeCallingDependencies(t *testing.T) {
	for _, tt := range []struct {
		name string
		call func(*Service) error
	}{
		{name: "region", call: func(s *Service) error { return s.SendOTP(context.Background(), "Russia", "+79990000000") }},
		{name: "phone", call: func(s *Service) error { return s.SendOTP(context.Background(), "RU", "79990000000") }},
		{name: "empty code", call: func(s *Service) error { _, err := s.VerifyOTP(context.Background(), "+79990000000", ""); return err }},
		{name: "short code", call: func(s *Service) error {
			_, err := s.VerifyOTP(context.Background(), "+79990000000", "12345")
			return err
		}},
		{name: "nondecimal code", call: func(s *Service) error {
			_, err := s.VerifyOTP(context.Background(), "+79990000000", "12345a")
			return err
		}},
		{name: "verify phone", call: func(s *Service) error { _, err := s.VerifyOTP(context.Background(), "bad", "012345"); return err }},
	} {
		t.Run(tt.name, func(t *testing.T) {
			f := newFlow(t)
			if err := tt.call(f.service()); !errors.Is(err, ErrInvalidInput) {
				t.Fatalf("invalid input error = %v", err)
			}
			f.assertEvents()
		})
	}
}

func TestSendOTPCompensatesFailedNotificationAfterCancellation(t *testing.T) {
	f := newFlow(t)
	type requestKey struct{}
	ctx, cancel := context.WithCancel(context.WithValue(context.Background(), requestKey{}, "request-value"))
	defer cancel()
	notificationErr, cleanupErr := errors.New("notification unavailable"), errors.New("cleanup unavailable")
	f.notifier = func(context.Context, string, string) error {
		f.events = append(f.events, "notify")
		cancel()
		return notificationErr
	}
	f.otp.revoke = func(cleanupCtx context.Context, phone, code string) error {
		f.events = append(f.events, "revoke-otp")
		if !errors.Is(ctx.Err(), context.Canceled) || cleanupCtx.Err() != nil {
			t.Fatalf("cleanup inherited cancellation: request = %v, cleanup = %v", ctx.Err(), cleanupCtx.Err())
		}
		if cleanupCtx.Value(requestKey{}) != "request-value" {
			t.Fatal("cleanup lost request values")
		}
		if _, ok := cleanupCtx.Deadline(); !ok {
			t.Fatal("cleanup context has no deadline")
		}
		if phone != f.account.Phone || code != "012345" {
			t.Fatalf("revoked OTP = (%q, %q)", phone, code)
		}
		return cleanupErr
	}
	err := f.service().SendOTP(ctx, "RU", f.account.Phone)
	if !errors.Is(err, notificationErr) || !errors.Is(err, cleanupErr) {
		t.Fatalf("notification error lost causes: %v", err)
	}
	f.assertEvents("find", "issue-otp", "notify", "revoke-otp")
}

func TestSendOTPRateLimitDoesNotPublish(t *testing.T) {
	f := newFlow(t)
	f.otp.issue = func(context.Context, string) (string, error) {
		f.events = append(f.events, "issue-otp")
		return "", domain.ErrOTPRateLimited
	}
	if err := f.service().SendOTP(context.Background(), "RU", f.account.Phone); !errors.Is(err, domain.ErrOTPRateLimited) {
		t.Fatalf("rate limit error = %v", err)
	}
	f.assertEvents("find", "issue-otp")
}

func TestVerifyOTPConsumesBeforeVerifyingAndSigning(t *testing.T) {
	for _, verified := range []bool{false, true} {
		t.Run(fmt.Sprintf("verified=%t", verified), func(t *testing.T) {
			f := newFlow(t)
			f.account.IsPhoneVerified = verified
			pair, err := f.service().VerifyOTP(context.Background(), " "+f.account.Phone+" ", " 012345 ")
			if err != nil || pair != f.pair {
				t.Fatalf("VerifyOTP() = %#v, %v", pair, err)
			}
			if verified {
				f.assertEvents("find", "consume-otp", "issue-tokens")
			} else {
				f.assertEvents("find", "consume-otp", "verify-phone", "issue-tokens")
			}
		})
	}
}

func TestVerifyOTPFailedConsumptionNeverSigns(t *testing.T) {
	for _, cause := range []error{domain.ErrInvalidCredentials, errors.New("redis unavailable")} {
		f := newFlow(t)
		f.account.IsPhoneVerified = false
		f.otp.consume = func(context.Context, string, string) error {
			f.events = append(f.events, "consume-otp")
			return fmt.Errorf("consume: %w", cause)
		}
		pair, err := f.service().VerifyOTP(context.Background(), f.account.Phone, "012345")
		if pair != (TokenPair{}) || !errors.Is(err, cause) {
			t.Fatalf("VerifyOTP() = %#v, %v; want empty pair and %v", pair, err, cause)
		}
		f.assertEvents("find", "consume-otp")
	}
}

func TestRefreshRequiresClaimsForAnExistingVerifiedAccount(t *testing.T) {
	for _, name := range []string{"wrong account", "unverified account", "missing account", "invalid signature"} {
		t.Run(name, func(t *testing.T) {
			f := newFlow(t)
			wantEvents := []string{"verify-refresh", "find"}
			switch name {
			case "wrong account":
				f.claims.UserID = "other-account"
			case "unverified account":
				f.account.IsPhoneVerified = false
			case "missing account":
				f.accounts.find = func(context.Context, string) (*domain.Account, error) {
					f.events = append(f.events, "find")
					return nil, domain.ErrAccountNotFound
				}
			case "invalid signature":
				f.tokens.refresh = func(string) (TokenClaims, error) {
					f.events = append(f.events, "verify-refresh")
					return TokenClaims{}, domain.ErrInvalidCredentials
				}
				wantEvents = []string{"verify-refresh"}
			}
			pair, err := f.service().Refresh(context.Background(), "refresh")
			if pair != (TokenPair{}) || !errors.Is(err, domain.ErrInvalidCredentials) {
				t.Fatalf("Refresh() = %#v, %v; want empty pair and invalid credentials", pair, err)
			}
			f.assertEvents(wantEvents...)
		})
	}
}

func TestRefreshReturnsTokensOnlyToAtomicConsumptionWinner(t *testing.T) {
	f := newFlow(t)
	consume := f.sessions.consume
	used := false
	f.sessions.consume = func(ctx context.Context, raw string, expiry time.Time) (bool, error) {
		if used {
			f.events = append(f.events, "consume-refresh")
			return false, nil
		}
		used = true
		return consume(ctx, raw, expiry)
	}
	svc := f.service()
	first, err := svc.Refresh(context.Background(), "refresh")
	if err != nil || first != f.pair {
		t.Fatalf("winning Refresh() = %#v, %v", first, err)
	}
	second, err := svc.Refresh(context.Background(), "refresh")
	if second != (TokenPair{}) || !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("replayed Refresh() = %#v, %v", second, err)
	}
	f.assertEvents("verify-refresh", "find", "issue-tokens", "consume-refresh", "verify-refresh", "find", "issue-tokens", "consume-refresh")
}

func TestRefreshPreservesBackendErrorsAndDoesNotReturnTokens(t *testing.T) {
	for _, name := range []string{"signature backend", "repository", "signing", "sessions"} {
		t.Run(name, func(t *testing.T) {
			f := newFlow(t)
			cause := errors.New(name + " unavailable")
			switch name {
			case "signature backend":
				f.tokens.refresh = func(string) (TokenClaims, error) { return TokenClaims{}, cause }
			case "repository":
				f.accounts.find = func(context.Context, string) (*domain.Account, error) { return nil, cause }
			case "signing":
				f.tokens.issue = func(domain.Account) (TokenPair, error) { return TokenPair{}, cause }
			case "sessions":
				f.sessions.consume = func(context.Context, string, time.Time) (bool, error) { return false, cause }
			}
			pair, err := f.service().Refresh(context.Background(), "refresh")
			if pair != (TokenPair{}) || !errors.Is(err, cause) {
				t.Fatalf("Refresh() = %#v, %v; want empty pair and %v", pair, err, cause)
			}
		})
	}
}

func TestLogoutRevokesBothTokensAndCanBeRepeated(t *testing.T) {
	f := newFlow(t)
	svc := f.service()
	for range 2 {
		if err := svc.Logout(context.Background(), "access", "refresh"); err != nil {
			t.Fatal(err)
		}
	}
	f.assertEvents("verify-access", "revoke-access", "verify-refresh", "revoke-refresh", "verify-access", "revoke-access", "verify-refresh", "revoke-refresh")
}

func TestLogoutIgnoresInvalidExpiredAndMissingTokens(t *testing.T) {
	for _, name := range []string{"missing", "invalid", "expired", "invalid access with valid refresh"} {
		t.Run(name, func(t *testing.T) {
			f := newFlow(t)
			access, refresh := "access", "refresh"
			invalid := func(string) (TokenClaims, error) {
				f.events = append(f.events, "invalid-token")
				return TokenClaims{}, fmt.Errorf("signature or expiry: %w", domain.ErrInvalidCredentials)
			}
			wantEvents := []string{"invalid-token", "invalid-token"}
			switch name {
			case "missing":
				access, refresh = "", ""
				wantEvents = nil
			case "invalid", "expired":
				f.tokens.access, f.tokens.refresh = invalid, invalid
			case "invalid access with valid refresh":
				f.tokens.access = invalid
				wantEvents = []string{"invalid-token", "verify-refresh", "revoke-refresh"}
			}
			if err := f.service().Logout(context.Background(), access, refresh); err != nil {
				t.Fatalf("Logout() = %v", err)
			}
			f.assertEvents(wantEvents...)
		})
	}
}

func TestLogoutPreservesBackendFailures(t *testing.T) {
	for _, name := range []string{"access verifier", "refresh verifier", "access revocation", "refresh revocation"} {
		t.Run(name, func(t *testing.T) {
			f := newFlow(t)
			cause := errors.New(name + " unavailable")
			switch name {
			case "access verifier":
				f.tokens.access = func(string) (TokenClaims, error) { return TokenClaims{}, cause }
			case "refresh verifier":
				f.tokens.refresh = func(string) (TokenClaims, error) { return TokenClaims{}, cause }
			case "access revocation", "refresh revocation":
				revoke := f.sessions.revoke
				f.sessions.revoke = func(ctx context.Context, raw string, expiry time.Time) error {
					if (name == "access revocation" && raw == "access") || (name == "refresh revocation" && raw == "refresh") {
						return cause
					}
					return revoke(ctx, raw, expiry)
				}
			}
			if err := f.service().Logout(context.Background(), "access", "refresh"); !errors.Is(err, cause) {
				t.Fatalf("Logout() = %v, want %v", err, cause)
			}
		})
	}
}

func TestRefreshRequiresToken(t *testing.T) {
	f := newFlow(t)
	if _, err := f.service().Refresh(context.Background(), " \t"); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("missing refresh error = %v, want invalid credentials", err)
	}
	f.assertEvents()
}

func TestLogoutAttemptsRefreshRevocationAfterAccessFailure(t *testing.T) {
	f := newFlow(t)
	cause := errors.New("access revocation unavailable")
	revoke := f.sessions.revoke
	f.sessions.revoke = func(ctx context.Context, raw string, expiry time.Time) error {
		if raw == "access" {
			f.events = append(f.events, "failed-access-revocation")
			return cause
		}
		return revoke(ctx, raw, expiry)
	}
	if err := f.service().Logout(context.Background(), "access", "refresh"); !errors.Is(err, cause) {
		t.Fatalf("logout error = %v, want original access revocation failure", err)
	}
	f.assertEvents("verify-access", "failed-access-revocation", "verify-refresh", "revoke-refresh")
}

func TestSendOTPAcceptsShortInternationalNumber(t *testing.T) {
	f := newFlow(t)
	f.account.Phone = "+6831234"
	if err := f.service().SendOTP(context.Background(), "NU", f.account.Phone); err != nil {
		t.Fatal(err)
	}
	f.assertEvents("find", "issue-otp", "notify")
}
