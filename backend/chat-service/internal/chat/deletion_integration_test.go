package chat

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"testing"

	"github.com/crucified999/chat-service/internal/models"
	"github.com/jackc/pgx/v5/pgxpool"
)

func testDeletionPermissions(t *testing.T, ctx context.Context, pool *pgxpool.Pool, service *Service, publisher *testPublisher, mediaURL string) {
	creator := testDevice(t, ctx, service, "delete-creator")
	admin := testDevice(t, ctx, service, "delete-admin")
	member := testDevice(t, ctx, service, "delete-member")
	direct, err := service.CreateRoom(ctx, creator.UserID, models.CreateRoomInput{
		Type: models.RoomTypeDirect, MemberIDs: []string{member.UserID},
	})
	if err != nil {
		t.Fatal(err)
	}
	name := "Deletion checks"
	group, err := service.CreateRoom(ctx, creator.UserID, models.CreateRoomInput{
		Type: models.RoomTypeGroup, Name: &name, MemberIDs: []string{admin.UserID, member.UserID},
	})
	if err != nil {
		t.Fatal(err)
	}
	group, err = service.SetMemberRole(ctx, creator.UserID, group.ID, admin.UserID, models.RoomRoleAdmin)
	if err != nil {
		t.Fatal(err)
	}

	send := func(room models.Room, sender models.EncryptionKey, file ...models.AttachmentInput) models.Message {
		t.Helper()
		keys := []models.EncryptionKey{creator, member}
		if room.ID == group.ID {
			keys = append(keys, admin)
		}
		envelope := testEnvelope(t, sender, keys...)
		input := models.SendMessageInput{EncryptedContent: &envelope}
		if len(file) > 0 {
			input.Kind, input.Attachments = models.MessageKindFile, file
		}
		msg, err := service.SendMessage(ctx, sender.UserID, room.ID, input)
		if err != nil {
			t.Fatal(err)
		}
		return msg
	}
	checkDelete := func(room models.Room, actor, id, scope string, wantErr error) {
		t.Helper()
		start := len(publisher.deliveries)
		err := service.DeleteMessage(ctx, actor, room.ID, id, scope)
		if !errors.Is(err, wantErr) {
			t.Fatalf("delete %s by %s in %s: got %v, want %v", scope, actor, room.Type, err, wantErr)
		}
		events := publisher.deliveries[start:]
		if wantErr != nil {
			if len(events) > 0 {
				t.Fatal("forbidden deletion notified clients")
			}
			return
		}
		want := slices.Clone(room.MemberIDs)
		if scope == models.MessageDeleteScopeSelf {
			want = []string{actor}
		}
		if len(events) != 1 {
			t.Fatalf("expected one deletion event, got %d", len(events))
		}
		got := slices.Clone(events[0].Recipients)
		slices.Sort(got)
		slices.Sort(want)
		var event struct {
			Type string
			Data map[string]string
		}
		if err := json.Unmarshal(events[0].Payload, &event); err != nil || event.Type != "message.deleted" ||
			event.Data["message_id"] != id || event.Data["room_id"] != room.ID || !slices.Equal(got, want) {
			t.Fatalf("unexpected deletion event %+v, recipients %v, want %v", event, got, want)
		}
	}

	const everyone = models.MessageDeleteScopeEveryone
	t.Run("a stale reaction removal cannot clear a newer reaction on the other client", func(t *testing.T) {
		message := send(direct, creator)
		for _, emoji := range []string{"👍", "🔥"} {
			if _, err := service.AddReaction(ctx, member.UserID, direct.ID, message.ID, emoji); err != nil {
				t.Fatal(err)
			}
		}
		start := len(publisher.deliveries)
		if err := service.RemoveReaction(ctx, member.UserID, direct.ID, message.ID, "👍"); err != nil {
			t.Fatal(err)
		}
		page, err := service.ListMessages(ctx, creator.UserID, direct.ID, 10, "")
		if err != nil || len(page.Items) != 1 || len(page.Items[0].Reactions) != 1 || page.Items[0].Reactions[0].Reaction != "🔥" {
			t.Fatalf("newer reaction lost: %+v, %v", page, err)
		}
		if len(publisher.deliveries) != start {
			t.Error("stale removal published a false reaction.updated event")
		}
		start = len(publisher.deliveries)
		if err := service.RemoveReaction(ctx, member.UserID, direct.ID, message.ID, "🔥"); err != nil {
			t.Fatal(err)
		}
		if len(publisher.deliveries) != start+1 || !slices.Equal(publisher.deliveries[start].Recipients, []string{creator.UserID}) {
			t.Error("real removal must notify the other participant")
		}
		checkDelete(direct, member.UserID, message.ID, everyone, nil)
	})
	for _, tc := range []struct {
		action string
		expire bool
	}{{"reaction", false}, {"reply", false}, {"reaction", true}, {"reply", true}} {
		change := "deletion"
		if tc.expire {
			change = "expiration"
		}
		t.Run(tc.action+" during parent "+change, func(t *testing.T) {
			parent := send(direct, creator)
			child := send(direct, member)
			defer checkDelete(direct, creator.UserID, child.ID, everyone, nil)
			tx, err := pool.Begin(ctx)
			if err != nil {
				t.Fatal(err)
			}
			defer tx.Rollback(ctx)
			if _, err := tx.Exec(ctx, "SELECT id FROM chat_messages WHERE id = $1 FOR UPDATE", parent.ID); err != nil {
				t.Fatal(err)
			}
			result := make(chan error, 1)
			go func() {
				var err error
				if tc.action == "reaction" {
					_, err = service.AddReaction(ctx, member.UserID, direct.ID, parent.ID, "👍")
				} else {
					_, err = service.AddReply(ctx, member.UserID, direct.ID, parent.ID, child.ID)
				}
				result <- err
			}()
			waitForBlockedTransaction(t, ctx, tx)
			update := `
				UPDATE chat_messages SET deleted_at = statement_timestamp(), encrypted_content = NULL, sender_key_id = NULL WHERE id = $1
			`
			if tc.expire {
				update = "UPDATE chat_messages SET expires_at = statement_timestamp() WHERE id = $1"
			}
			if _, err := tx.Exec(ctx, update, parent.ID); err != nil {
				t.Fatal(err)
			}
			if err := tx.Commit(ctx); err != nil {
				t.Fatal(err)
			}
			if err := <-result; !errors.Is(err, ErrNotFound) {
				t.Fatalf("accepted %s after %s: %v", tc.action, change, err)
			}
		})
	}
	first := send(direct, creator)
	second := send(direct, member)
	if _, err := service.EditMessage(ctx, member.UserID, direct.ID, first.ID, "", second.EncryptedContent); !errors.Is(err, ErrForbidden) {
		t.Fatalf("direct recipient edited another person's text: %v", err)
	}
	checkDelete(direct, admin.UserID, first.ID, everyone, ErrForbidden)
	checkDelete(group, creator.UserID, first.ID, everyone, ErrNotFound)
	if _, err := service.AddReply(ctx, member.UserID, direct.ID, first.ID, second.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := service.AddReaction(ctx, member.UserID, direct.ID, first.ID, "👍"); err != nil {
		t.Fatal(err)
	}
	checkDelete(direct, member.UserID, first.ID, everyone, nil)
	for _, id := range direct.MemberIDs {
		page, err := service.ListMessages(ctx, id, direct.ID, 10, "")
		if err != nil || len(page.Items) != 1 || page.Items[0].ID != second.ID || page.Items[0].ReplyTo != nil {
			t.Fatalf("preview of deleted parent visible to %s: %+v, %v", id, page, err)
		}
	}
	var hasReactions bool
	if err := pool.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM chat_message_reactions WHERE message_id=$1)", first.ID).Scan(&hasReactions); err != nil || hasReactions {
		t.Fatalf("reaction survived deletion: %v", err)
	}
	checkDelete(direct, creator.UserID, second.ID, everyone, nil)
	for _, id := range direct.MemberIDs {
		if page, err := service.ListMessages(ctx, id, direct.ID, 10, ""); err != nil || len(page.Items) != 0 {
			t.Fatalf("direct messages still visible to %s: %+v, %v", id, page, err)
		}
		if room, err := service.GetRoom(ctx, id, direct.ID); err != nil || room.LastMessage != nil || room.UnreadCount != 0 {
			t.Fatalf("deleted preview or unread counter visible to %s: %+v, %v", id, room, err)
		}
	}

	own := send(group, member)
	moderator := send(group, admin)
	ownerEdit := testEnvelope(t, creator, creator, admin, member)
	if _, err := service.EditMessage(ctx, creator.UserID, group.ID, own.ID, "", &ownerEdit); !errors.Is(err, ErrForbidden) {
		t.Fatalf("group creator edited another person's text: %v", err)
	}
	checkDelete(group, admin.UserID, own.ID, everyone, ErrForbidden)
	checkDelete(group, member.UserID, moderator.ID, everyone, ErrForbidden)
	checkDelete(group, member.UserID, own.ID, everyone, nil)
	checkDelete(group, admin.UserID, moderator.ID, everyone, nil)

	uploaded, err := service.UploadMedia(ctx, member.UserID, group.ID, models.MessageKindFile,
		encryptedFileName, encryptedMIMEType, bytes.NewReader(bytes.Repeat([]byte{1}, 33)), true)
	if err != nil {
		t.Fatal(err)
	}
	file := send(group, member, models.AttachmentInput{
		Kind: uploaded.Kind, MediaKey: uploaded.MediaKey, MimeType: uploaded.MimeType,
		SizeBytes: uploaded.SizeBytes, FileName: uploaded.FileName,
	})
	attachmentID := file.Attachments[0].ID
	checkDelete(group, admin.UserID, file.ID, models.MessageDeleteScopeSelf, nil)
	if _, _, err := service.OpenAttachment(ctx, admin.UserID, group.ID, attachmentID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("hidden attachment still visible: %v", err)
	}
	if _, object, err := service.OpenAttachment(ctx, creator.UserID, group.ID, attachmentID); err != nil {
		t.Fatalf("local hide affected the creator: %v", err)
	} else {
		object.Body.Close()
	}
	checkDelete(group, creator.UserID, file.ID, everyone, nil)
	for _, id := range group.MemberIDs {
		if _, _, err := service.OpenAttachment(ctx, id, group.ID, attachmentID); !errors.Is(err, ErrNotFound) {
			t.Fatalf("deleted attachment still visible to %s: %v", id, err)
		}
	}
	var queuedOwner string
	if err := pool.QueryRow(ctx, "SELECT owner_id FROM chat_expired_media WHERE media_key = $1", uploaded.MediaKey).Scan(&queuedOwner); err != nil || queuedOwner != member.UserID {
		t.Fatalf("incorrect media cleanup owner %q: %v", queuedOwner, err)
	}
	if err := service.cleanupExpired(ctx); err != nil {
		t.Fatal(err)
	}
	response, err := http.Get(mediaURL + "/files/" + uploaded.MediaKey)
	if err != nil {
		t.Fatal(err)
	}
	response.Body.Close()
	if response.StatusCode != http.StatusNotFound {
		t.Fatalf("media object survived cleanup: %s", response.Status)
	}

	// Start deleting as a current member, then complete a preceding removal
	// while the delete transaction is waiting to lock the same room.
	pending := send(group, member)
	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, "SELECT id FROM chat_rooms WHERE id = $1 FOR UPDATE", group.ID); err != nil {
		t.Fatal(err)
	}
	result := make(chan error, 1)
	go func() {
		result <- service.DeleteMessage(ctx, member.UserID, group.ID, pending.ID, everyone)
	}()
	waitForBlockedTransaction(t, ctx, tx)
	if _, err := tx.Exec(ctx, "DELETE FROM chat_room_members WHERE room_id = $1 AND user_id = $2", group.ID, member.UserID); err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	if err := <-result; !errors.Is(err, ErrForbidden) {
		t.Fatalf("former member deleted their message: %v", err)
	}
	if page, err := service.ListMessages(ctx, creator.UserID, group.ID, 10, ""); err != nil || len(page.Items) != 1 || page.Items[0].ID != pending.ID {
		t.Fatalf("unexpected group history after removal: %+v, %v", page, err)
	}
}
