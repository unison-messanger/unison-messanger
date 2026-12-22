package contacts

import (
	"context"
	"errors"
	"time"

	usersv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/users/v1"
)

type Directory struct{ client usersv1.UsersServiceClient }

func New(client usersv1.UsersServiceClient) *Directory { return &Directory{client: client} }

// Read saved contacts from the owning service, including every cursor page.
func (d *Directory) ContainsAll(ctx context.Context, userID string, memberIDs []string) (bool, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	wanted := make(map[string]bool, len(memberIDs))
	for _, id := range memberIDs {
		wanted[id] = true
	}
	cursor := ""
	visited := map[string]bool{}
	for len(wanted) > 0 {
		page, err := d.client.ListContacts(ctx, &usersv1.ListContactsRequest{UserId: userID, Cursor: cursor})
		if err != nil {
			return false, err
		}
		if page == nil {
			return false, errors.New("empty contact directory response")
		}
		for _, user := range page.Items {
			delete(wanted, user.GetId())
		}
		cursor = page.NextCursor
		if cursor == "" {
			break
		}
		if visited[cursor] {
			return false, errors.New("repeated contact cursor")
		}
		visited[cursor] = true
	}
	return len(wanted) == 0, nil
}
