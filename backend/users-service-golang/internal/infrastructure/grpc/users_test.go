package grpcserver

import (
	"context"
	"testing"

	usersv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/users/v1"
	"github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/domain"
	settingsrepository "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/settings"
	usersrepository "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/users"
	settingsservice "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/service/settings"
	usersservice "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/service/users"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

func TestUpdateProfileDistinguishesOmittedAndEmptyFields(t *testing.T) {
	empty := ""
	repo := &usersRepositoryStub{
		update: func(userID string, update domain.UserUpdate) (domain.User, error) {
			if userID != "user" || update.UserName != nil || update.DisplayName != nil || update.Bio == nil || *update.Bio != "" {
				t.Fatalf("unexpected patch for %q: %+v", userID, update)
			}
			return domain.User{ID: userID, UserName: "alice", DisplayName: "Alice"}, nil
		},
	}
	handler := NewUsersHandler(usersservice.NewUsersService(repo), nil, nil, nil, nil)
	profile, err := handler.UpdateProfile(context.Background(), &usersv1.UpdateProfileRequest{UserId: "user", Bio: &empty})
	if err != nil {
		t.Fatal(err)
	}
	if profile.GetUsername() != "alice" || profile.GetDisplayName() != "Alice" || profile.GetBio() != "" {
		t.Fatalf("unexpected profile: %v", profile)
	}
}

func TestSearchUsersTrimsQueryAndBoundsLimit(t *testing.T) {
	for _, tt := range []struct {
		name      string
		query     string
		limit     int32
		wantLimit int
	}{
		{name: "empty", query: " \t ", limit: 5},
		{name: "default", query: "  aLiCe ", wantLimit: 20},
		{name: "negative", query: "aLiCe", limit: -10, wantLimit: 20},
		{name: "capped", query: "aLiCe", limit: 50, wantLimit: 20},
		{name: "requested", query: "aLiCe", limit: 4, wantLimit: 4},
	} {
		t.Run(tt.name, func(t *testing.T) {
			repo := &usersRepositoryStub{
				search: func(query, excludeUserID string, limit int) ([]domain.User, error) {
					if tt.wantLimit == 0 {
						t.Fatal("blank search reached repository")
					}
					if query != "aLiCe" || excludeUserID != "me" || limit != tt.wantLimit {
						t.Fatalf("unexpected search %q excluding %q with limit %d", query, excludeUserID, limit)
					}
					return []domain.User{{ID: "other", UserName: "alice"}}, nil
				},
			}
			handler := NewUsersHandler(usersservice.NewUsersService(repo), nil, nil, nil, nil)
			found, err := handler.SearchUsers(context.Background(), &usersv1.SearchUsersRequest{UserId: "me", Query: tt.query, Limit: tt.limit})
			if err != nil {
				t.Fatal(err)
			}
			items := found.GetItems()
			if tt.wantLimit == 0 {
				if len(items) != 0 {
					t.Fatalf("blank search returned %v", items)
				}
				return
			}
			if len(items) != 1 || items[0].GetId() != "other" {
				t.Fatalf("unexpected search results: %v", items)
			}
		})
	}
}

func TestUpdateSettingsPreservesPresenceAndRejectsInvalidOptions(t *testing.T) {
	repo := &settingsRepositoryStub{
		update: func(userID string, update domain.SettingsUpdate) (domain.Settings, error) {
			if userID != "user" || update.CanSeePhone == nil || *update.CanSeePhone != domain.NONE ||
				update.CanSeeLastSeen != nil || update.Theme != nil || update.PersonalColorsName == nil || *update.PersonalColorsName != "" {
				t.Fatalf("unexpected settings patch for %q: %+v", userID, update)
			}
			return domain.Settings{CanSeePhone: *update.CanSeePhone, Theme: "SYSTEM"}, nil
		},
	}
	handler := NewUsersHandler(nil, nil, settingsservice.NewSettingsService(repo), nil, nil)
	empty, phone := "", "NOBODY"
	settings, err := handler.UpdateSettings(context.Background(), &usersv1.UpdateSettingsRequest{
		UserId: "user", Phone: &phone, PersonalColorsName: &empty,
	})
	if err != nil {
		t.Fatal(err)
	}
	if settings.GetPhone() != "NOBODY" || settings.GetTheme() != "SYSTEM" {
		t.Fatalf("unexpected settings: %v", settings)
	}

	invalid := "invalid"
	for _, req := range []*usersv1.UpdateSettingsRequest{
		{UserId: "user", Phone: &invalid},
		{UserId: "user", LastSeen: &invalid},
		{UserId: "user", ProfilePhotos: &invalid},
		{UserId: "user", FontSize: &invalid},
		{UserId: "user", FontSize: &empty},
	} {
		if _, err := handler.UpdateSettings(context.Background(), req); status.Code(err) != codes.InvalidArgument {
			t.Errorf("UpdateSettings(%v) got %v, want InvalidArgument", req, err)
		}
	}
}

type usersRepositoryStub struct {
	usersrepository.UsersRepository
	update func(string, domain.UserUpdate) (domain.User, error)
	search func(string, string, int) ([]domain.User, error)
}

func (r *usersRepositoryStub) UpdateUser(_ context.Context, userID string, update domain.UserUpdate) (domain.User, error) {
	return r.update(userID, update)
}

func (r *usersRepositoryStub) SearchUsers(_ context.Context, query, excludeUserID string, limit int) ([]domain.User, error) {
	return r.search(query, excludeUserID, limit)
}

type settingsRepositoryStub struct {
	settingsrepository.SettingsRepository
	update func(string, domain.SettingsUpdate) (domain.Settings, error)
}

func (r *settingsRepositoryStub) UpdateSettings(_ context.Context, userID string, update domain.SettingsUpdate) (domain.Settings, error) {
	return r.update(userID, update)
}
