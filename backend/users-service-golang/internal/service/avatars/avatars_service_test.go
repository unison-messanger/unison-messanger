package avatars_service

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/infrastructure/media"
	avatarsrepository "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/avatars"
)

func TestUploadAvatarCompensatesAmbiguousMediaFailureAfterCancellation(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	var uploadedKey, deletedKey string
	files := &avatarStorageStub{
		upload: func(key string) (media.UploadResult, error) {
			uploadedKey = key
			cancel()
			return media.UploadResult{}, errors.Join(media.ErrUploadOutcomeUnknown, context.Canceled)
		},
		delete: func(cleanup context.Context, userID, key string) error {
			if cleanup.Err() != nil || userID != "user" {
				t.Fatalf("cleanup used canceled context or wrong user (%v, %q)", cleanup.Err(), userID)
			}
			if _, bounded := cleanup.Deadline(); !bounded {
				t.Fatal("cleanup context has no deadline")
			}
			deletedKey = key
			return nil
		},
	}
	service := NewAvatarsService(nil, userReaderStub{}, files, nil)
	_, err := service.UploadAvatar(ctx, "user", "avatar.PNG", "image/png", []byte("\x89PNG\r\n\x1a\n"))
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("got %v, want cancellation", err)
	}
	if uploadedKey != deletedKey || !strings.HasPrefix(uploadedKey, "avatars/user/") || !strings.HasSuffix(uploadedKey, ".png") {
		t.Fatalf("cleanup deleted %q for upload %q", deletedKey, uploadedKey)
	}
}

func TestUploadAvatarPreservesMediaAfterAmbiguousSuccessfulCommit(t *testing.T) {
	var uploadedKey string
	files := &avatarStorageStub{
		upload: func(key string) (media.UploadResult, error) {
			uploadedKey = key
			return media.UploadResult{Key: key, URL: "https://media.example/avatar"}, nil
		},
		delete: func(context.Context, string, string) error {
			t.Fatal("committed avatar was removed from storage")
			return nil
		},
	}
	repo := &avatarRepositoryStub{
		add: func(string, string, string) (domain.User, error) {
			return domain.User{}, context.DeadlineExceeded
		},
		afterWrite: func(userID string) (domain.User, error) {
			return domain.User{ID: userID, Avatars: []domain.Avatar{{ID: "committed", Key: uploadedKey}}}, nil
		},
	}
	service := NewAvatarsService(repo, userReaderStub{}, files, nil)
	user, err := service.UploadAvatar(context.Background(), "user", "avatar.png", "image/png", []byte("\x89PNG\r\n\x1a\n"))
	if err != nil || len(user.Avatars) != 1 || user.Avatars[0].ID != "committed" {
		t.Fatalf("got %+v, %v, want committed avatar", user, err)
	}
}

type userReaderStub struct{}

func (userReaderStub) GetUser(_ context.Context, userID string) (domain.User, error) {
	return domain.User{ID: userID}, nil
}

type avatarStorageStub struct {
	upload func(string) (media.UploadResult, error)
	delete func(context.Context, string, string) error
}

func (s *avatarStorageStub) Upload(_ context.Context, _, key, _, _ string, _ []byte) (media.UploadResult, error) {
	return s.upload(key)
}

func (s *avatarStorageStub) Delete(ctx context.Context, userID, key string) error {
	return s.delete(ctx, userID, key)
}

type avatarRepositoryStub struct {
	avatarsrepository.AvatarRepository
	add        func(string, string, string) (domain.User, error)
	afterWrite func(string) (domain.User, error)
}

func (r *avatarRepositoryStub) AddAvatar(_ context.Context, userID, key, url string) (domain.User, error) {
	return r.add(userID, key, url)
}

func (r *avatarRepositoryStub) GetUserAfterAvatarWrite(_ context.Context, userID string) (domain.User, error) {
	return r.afterWrite(userID)
}
