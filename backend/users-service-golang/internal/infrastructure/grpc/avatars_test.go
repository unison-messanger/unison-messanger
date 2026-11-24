package grpcserver

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/infrastructure/media"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

func TestUsersHandlerPreservesAvatarHistory(t *testing.T) {
	createdAt := time.Date(2026, 1, 2, 10, 0, 0, 0, time.FixedZone("test", 3*60*60))
	user := domain.User{Avatars: []domain.Avatar{
		{ID: "legacy", Url: "https://legacy.example/avatar.jpg", CreatedAt: createdAt},
		{ID: "new", Key: "avatars/user/avatar.png", Url: "https://media.example/files/avatars/user/avatar.png", CreatedAt: createdAt.Add(time.Millisecond)},
	}}

	tests := []struct {
		name     string
		override string
		wantURL  string
	}{
		{name: "stored media URL", wantURL: "https://media.example/files/avatars/user/avatar.png"},
		{name: "public URL override", override: "https://cdn.example/files/avatars/user/avatar.png", wantURL: "https://cdn.example/files/avatars/user/avatar.png"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			handler := NewUsersHandler(nil, nil, nil, func(string) string { return tt.override }, nil)
			avatars := handler.toProfile(user).GetAvatars()
			if len(avatars) != 2 {
				t.Fatalf("got %d avatars, want 2", len(avatars))
			}
			if avatars[0].GetId() != "legacy" || avatars[0].GetUrl() != "https://legacy.example/avatar.jpg" || avatars[0].GetCreatedAt() != "2026-01-02T07:00:00.000Z" {
				t.Errorf("unexpected legacy avatar: %v", avatars[0])
			}
			if avatars[1].GetId() != "new" || avatars[1].GetUrl() != tt.wantURL || avatars[1].GetCreatedAt() != "2026-01-02T07:00:00.001Z" {
				t.Errorf("unexpected media avatar: %v", avatars[1])
			}
		})
	}
}

func TestUsersHandlerMapsWrappedErrors(t *testing.T) {
	log := logger.NewWithHandler(slog.NewTextHandler(io.Discard, nil))
	handler := NewUsersHandler(nil, nil, nil, nil, log)
	tests := []struct {
		err  error
		want codes.Code
	}{
		{err: domain.ErrInvalidAvatar, want: codes.InvalidArgument},
		{err: domain.ErrAvatarLimitReached, want: codes.ResourceExhausted},
		{err: domain.ErrAvatarNotFound, want: codes.NotFound},
		{err: domain.ErrUserNotFound, want: codes.NotFound},
		{err: domain.ErrUserAlreadyExists, want: codes.AlreadyExists},
		{err: domain.ErrUsernameTaken, want: codes.AlreadyExists},
		{err: domain.ErrInvalidSettings, want: codes.InvalidArgument},
		{err: media.ErrUnavailable, want: codes.Unavailable},
		{err: context.Canceled, want: codes.Canceled},
		{err: context.DeadlineExceeded, want: codes.DeadlineExceeded},
	}
	for _, tt := range tests {
		err := handler.rpcError("UploadAvatar", fmt.Errorf("operation failed: %w", tt.err))
		if got := status.Code(err); got != tt.want {
			t.Errorf("status for %v = %v, want %v", tt.err, got, tt.want)
		}
	}
}
