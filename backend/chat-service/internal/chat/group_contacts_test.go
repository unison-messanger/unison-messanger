package chat

import (
	"context"
	"errors"
	"reflect"
	"testing"

	"github.com/crucified999/chat-service/internal/models"
)

type contactDirectoryFunc func(context.Context, string, []string) (bool, error)

func (f contactDirectoryFunc) ContainsAll(ctx context.Context, owner string, ids []string) (bool, error) {
	return f(ctx, owner, ids)
}

func TestCreateGroupRejectsUsersOutsideContacts(t *testing.T) {
	service := NewService(nil, nil, nil, nil, nil, "", WithContacts(contactDirectoryFunc(func(_ context.Context, owner string, ids []string) (bool, error) {
		if owner != "owner" || !reflect.DeepEqual(ids, []string{"alice", "outsider"}) {
			t.Fatalf("unexpected check: %q %v", owner, ids)
		}
		return false, nil
	})))
	name := "Group"
	_, err := service.CreateRoom(context.Background(), "owner", models.CreateRoomInput{Type: models.RoomTypeGroup, Name: &name, MemberIDs: []string{"owner", "alice", "alice", "outsider"}})
	if !errors.Is(err, ErrGroupContacts) {
		t.Fatalf("expected contact rejection before persistence, got %v", err)
	}
}
func TestCreateGroupRequiresWorkingContactDirectory(t *testing.T) {
	unavailable := errors.New("users service unavailable")
	name := "Group"
	input := models.CreateRoomInput{Type: models.RoomTypeGroup, Name: &name, MemberIDs: []string{"alice"}}
	service := NewService(nil, nil, nil, nil, nil, "", WithContacts(contactDirectoryFunc(func(context.Context, string, []string) (bool, error) { return false, unavailable })))
	if _, err := service.CreateRoom(context.Background(), "owner", input); !errors.Is(err, unavailable) {
		t.Fatalf("expected unavailable, got %v", err)
	}
	service = NewService(nil, nil, nil, nil, nil, "")
	if _, err := service.CreateRoom(context.Background(), "owner", input); err == nil {
		t.Fatal("group must not be persisted without a contact directory")
	}
}
