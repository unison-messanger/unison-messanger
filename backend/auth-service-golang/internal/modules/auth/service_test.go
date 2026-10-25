package auth

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/domain"
)

type accountRepositoryFunc func(context.Context, domain.Account) (*domain.Account, error)

func (f accountRepositoryFunc) Create(ctx context.Context, account domain.Account) (*domain.Account, error) {
	return f(ctx, account)
}

func (f accountRepositoryFunc) FindByPhone(context.Context, string) (*domain.Account, error) {
	return nil, errors.New("unexpected FindByPhone")
}

func (f accountRepositoryFunc) VerifyPhone(context.Context, string) (*domain.Account, error) {
	return nil, errors.New("unexpected VerifyPhone")
}

func TestCreateAccountOwnsInitialState(t *testing.T) {
	ctx := context.WithValue(context.Background(), struct{}{}, "request")
	before := time.Now().UTC()
	var created domain.Account
	// Return the persisted record to check that database-managed values are kept.
	persisted := &domain.Account{ID: "persisted-record"}
	svc := New(accountRepositoryFunc(func(gotCtx context.Context, account domain.Account) (*domain.Account, error) {
		if gotCtx != ctx {
			t.Error("repository did not receive the request context")
		}
		created = account
		return persisted, nil
	}), Dependencies{})
	got, err := svc.CreateAccount(ctx, CreateAccountInput{Region: " RU ", Phone: " +79990000000 "})
	if err != nil {
		t.Fatal(err)
	}
	if got != persisted {
		t.Fatal("service did not return the persisted account")
	}
	if created.Region != "RU" || created.Phone != "+79990000000" || created.IsPhoneVerified {
		t.Fatalf("invalid initial account state: %+v", created)
	}
	if created.CreatedAt.Before(before) || created.CreatedAt.After(time.Now().UTC()) || !created.CreatedAt.Equal(created.UpdatedAt) || created.CreatedAt.Location() != time.UTC {
		t.Fatalf("invalid creation timestamps: %v / %v", created.CreatedAt, created.UpdatedAt)
	}
	id, err := uuid.Parse(created.ID)
	if err != nil || id.Version() != 4 || id.Variant() != uuid.RFC4122 || id.String() != created.ID {
		t.Fatalf("invalid UUID v4 account ID: %q", created.ID)
	}
}

func TestCreateAccountRejectsMissingFieldsWithoutPersistence(t *testing.T) {
	for _, input := range []CreateAccountInput{{}, {Region: "RU"}, {Phone: "+79990000000"}, {Region: " ", Phone: "+79990000000"}, {Region: "RU", Phone: " "}} {
		svc := New(accountRepositoryFunc(func(context.Context, domain.Account) (*domain.Account, error) {
			t.Fatal("invalid input reached the repository")
			return nil, nil
		}), Dependencies{})
		if _, err := svc.CreateAccount(context.Background(), input); !errors.Is(err, ErrInvalidInput) {
			t.Errorf("input %+v: got %v, want ErrInvalidInput", input, err)
		}
	}
}

func TestCreateAccountPreservesRepositoryErrors(t *testing.T) {
	for _, expected := range []error{domain.ErrAccountAlreadyExists, context.Canceled, errors.New("database unavailable")} {
		svc := New(accountRepositoryFunc(func(context.Context, domain.Account) (*domain.Account, error) {
			return nil, expected
		}), Dependencies{})
		got, err := svc.CreateAccount(context.Background(), CreateAccountInput{Region: "RU", Phone: "+79990000000"})
		if got != nil || !errors.Is(err, expected) {
			t.Errorf("got (%v, %v), want (nil, %v)", got, err, expected)
		}
	}
}

func TestCreateAccountCanceledContextDoesNotPersist(t *testing.T) {
	svc := New(accountRepositoryFunc(func(context.Context, domain.Account) (*domain.Account, error) {
		t.Fatal("canceled request reached the repository")
		return nil, nil
	}), Dependencies{})
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := svc.CreateAccount(ctx, CreateAccountInput{Region: "RU", Phone: "+79990000000"}); !errors.Is(err, context.Canceled) {
		t.Fatalf("got %v, want context.Canceled", err)
	}
}
