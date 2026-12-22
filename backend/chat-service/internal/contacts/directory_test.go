package contacts

import (
	"context"
	"errors"
	"testing"

	usersv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/users/v1"
	"google.golang.org/grpc"
)

type clientStub struct {
	usersv1.UsersServiceClient
	list func(context.Context, *usersv1.ListContactsRequest) (*usersv1.ListContactsResponse, error)
}

func (c clientStub) ListContacts(ctx context.Context, req *usersv1.ListContactsRequest, _ ...grpc.CallOption) (*usersv1.ListContactsResponse, error) {
	return c.list(ctx, req)
}
func TestContainsAllUsesSavedContactsAcrossPages(t *testing.T) {
	calls := 0
	directory := New(clientStub{list: func(ctx context.Context, req *usersv1.ListContactsRequest) (*usersv1.ListContactsResponse, error) {
		calls++
		if req.UserId != "owner" {
			t.Fatalf("wrong contact owner: %q", req.UserId)
		}
		if _, deadline := ctx.Deadline(); !deadline {
			t.Fatal("directory request needs a timeout")
		}
		switch req.Cursor {
		case "":
			return &usersv1.ListContactsResponse{Items: []*usersv1.UserProfile{{Id: "alice"}}, NextCursor: "page2"}, nil
		case "page2":
			return &usersv1.ListContactsResponse{Items: []*usersv1.UserProfile{{Id: "bob"}}}, nil
		default:
			t.Fatalf("unexpected cursor: %q", req.Cursor)
			return nil, nil
		}
	}})
	allowed, err := directory.ContainsAll(context.Background(), "owner", []string{"alice", "bob"})
	if err != nil || !allowed || calls != 2 {
		t.Fatalf("allowed=%v calls=%d err=%v", allowed, calls, err)
	}
	allowed, err = directory.ContainsAll(context.Background(), "owner", []string{"outsider"})
	if err != nil || allowed {
		t.Fatalf("noncontact allowed=%v err=%v", allowed, err)
	}
}
func TestContainsAllFailsClosed(t *testing.T) {
	for _, test := range []struct {
		name string
		page *usersv1.ListContactsResponse
		err  error
	}{
		{name: "unavailable", err: errors.New("unavailable")},
		{name: "nil response"},
		{name: "repeated cursor", page: &usersv1.ListContactsResponse{NextCursor: "same"}},
	} {
		t.Run(test.name, func(t *testing.T) {
			directory := New(clientStub{list: func(context.Context, *usersv1.ListContactsRequest) (*usersv1.ListContactsResponse, error) {
				return test.page, test.err
			}})
			allowed, err := directory.ContainsAll(context.Background(), "owner", []string{"outsider"})
			if err == nil || allowed {
				t.Fatalf("allowed=%v err=%v", allowed, err)
			}
		})
	}
}
