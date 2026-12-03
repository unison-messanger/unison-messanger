package moderation

import (
	"context"
	"errors"
	"testing"

	"github.com/unison-messanger/unison-messanger/backend/auth-service-golang/internal/modules/auth"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	moderationv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/moderation/v1"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

type tokenVerifier map[string]string

func (v tokenVerifier) VerifyAccess(raw string) (auth.TokenClaims, error) {
	id, ok := v[raw]
	if !ok {
		return auth.TokenClaims{}, errors.New("unknown test token")
	}
	return auth.TokenClaims{UserID: id}, nil
}

type revocationStore struct {
	auth.SessionStore
}

func (s revocationStore) IsRevoked(_ context.Context, raw string) (bool, error) {
	return raw == "revoked-token", nil
}

type accessRepository struct {
	Repository
	lastActor  string
	lastAction string
}

func (r *accessRepository) IsActive(_ context.Context, id string) (bool, error) {
	return id != "inactive", nil
}

func (r *accessRepository) ChangeAccount(_ context.Context, userID, actorID, action string) (bool, error) {
	r.lastActor, r.lastAction = actorID, action
	return userID == "user", nil
}

func TestModerationRequiresAnActiveAdministrator(t *testing.T) {
	ctx := context.Background()
	repo := &accessRepository{}
	controller := New(repo,
		tokenVerifier{"admin-token": "admin", "user-token": "user", "blocked-token": "inactive", "revoked-token": "admin"},
		revocationStore{}, []string{"admin"}, logger.NewText("test"))

	for _, test := range []struct {
		token    string
		targetID string
		wantCode codes.Code
	}{
		{"unknown-token", "user", codes.Unauthenticated},
		{"blocked-token", "user", codes.Unauthenticated},
		{"revoked-token", "user", codes.Unauthenticated},
		{"user-token", "user", codes.PermissionDenied},
		{"admin-token", "admin", codes.PermissionDenied},
		{"admin-token", "missing", codes.NotFound},
		{"admin-token", "user", codes.OK},
	} {
		_, err := controller.ChangeAccount(ctx, &moderationv1.ChangeAccountRequest{
			AccessToken: test.token, UserId: test.targetID, Action: "block",
		})
		if status.Code(err) != test.wantCode {
			t.Errorf("change account with %s for target %s = %v; want %s", test.token, test.targetID, err, test.wantCode)
		}
	}
	if repo.lastActor != "admin" || repo.lastAction != "block" {
		t.Errorf("moderation write used actor %q and action %q", repo.lastActor, repo.lastAction)
	}
}
