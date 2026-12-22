package chat

import (
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/crucified999/chat-service/internal/media"
	"github.com/crucified999/chat-service/internal/migrations"
	"github.com/crucified999/chat-service/internal/models"
	"github.com/crucified999/chat-service/internal/pkg/database"
	"github.com/crucified999/chat-service/internal/repository"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestChatFeaturesPostgres(t *testing.T) {
	dsn := os.Getenv("CHAT_TEST_DB_URL")
	if dsn == "" {
		t.Skip("set CHAT_TEST_DB_URL to a disposable PostgreSQL database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	poolConfig, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(err)
	}
	schema := "chat_test_" + uuid.New().String()
	adminPool, err := pgxpool.NewWithConfig(ctx, poolConfig.Copy())
	if err != nil {
		t.Fatal(err)
	}
	defer adminPool.Close()
	quotedSchema := pgx.Identifier{schema}.Sanitize()
	if _, err := adminPool.Exec(ctx, "CREATE SCHEMA "+quotedSchema); err != nil {
		t.Fatal(err)
	}
	defer adminPool.Exec(context.Background(), "DROP SCHEMA "+quotedSchema+" CASCADE")
	poolConfig.ConnConfig.RuntimeParams["search_path"] = quotedSchema
	pool, err := pgxpool.NewWithConfig(ctx, poolConfig)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := migrations.Run(ctx, pool); err != nil {
		t.Fatal(err)
	}

	db := &database.Database{Pool: pool}
	roomRepository := repository.NewRoomRepository(db, nil)
	messageRepository := repository.NewMessageRepository(db)
	publisher := &testPublisher{}
	mediaServer := httptest.NewServer(&testMedia{objects: map[string][]byte{}})
	defer mediaServer.Close()
	service := NewService(roomRepository, messageRepository, nil, publisher, media.NewClient(mediaServer.URL, "test-ticket"), "",
		WithContacts(contactDirectoryFunc(func(context.Context, string, []string) (bool, error) { return true, nil })))

	t.Run("deletion permissions", func(t *testing.T) {
		testDeletionPermissions(t, ctx, pool, service, publisher, mediaServer.URL)
	})

	t.Run("direct messages", func(t *testing.T) {
		alice := testDevice(t, ctx, service, "alice")
		bob := testDevice(t, ctx, service, "bob")
		direct, err := service.CreateRoom(ctx, alice.UserID, models.CreateRoomInput{
			Type: models.RoomTypeDirect, MemberIDs: []string{bob.UserID},
		})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := service.SetMessageTTL(ctx, bob.UserID, direct.ID, 60); err != nil {
			t.Fatal(err)
		}
		first := testEnvelope(t, alice, alice, bob)
		parent, err := service.SendMessage(ctx, alice.UserID, direct.ID, models.SendMessageInput{EncryptedContent: &first})
		if err != nil || parent.ExpiresAt == nil || parent.ExpiresAt.Sub(parent.CreatedAt) != time.Minute {
			t.Fatalf("direct message TTL: %+v, %v", parent, err)
		}
		if _, err := service.SetMessageTTL(ctx, alice.UserID, direct.ID, 0); err != nil {
			t.Fatal(err)
		}
		second := testEnvelope(t, bob, alice, bob)
		answer, err := service.SendMessage(ctx, bob.UserID, direct.ID, models.SendMessageInput{EncryptedContent: &second})
		if err != nil || answer.ExpiresAt != nil {
			t.Fatalf("direct reply after disabling TTL: %+v, %v", answer, err)
		}
		if _, err := service.AddReply(ctx, alice.UserID, direct.ID, parent.ID, answer.ID); !errors.Is(err, ErrNotFound) {
			t.Fatalf("another user changed the reply reference: %v", err)
		}
		if _, err := service.AddReply(ctx, bob.UserID, direct.ID, parent.ID, answer.ID); err != nil {
			t.Fatal(err)
		}
		updated := testEnvelope(t, alice, bob, alice)
		edited, err := service.EditMessage(ctx, alice.UserID, direct.ID, parent.ID, "", &updated)
		if err != nil || edited.ExpiresAt == nil || !edited.ExpiresAt.Equal(*parent.ExpiresAt) {
			t.Fatalf("direct edit changed the original deadline: %+v, %v", edited, err)
		}
		page, err := service.ListMessages(ctx, bob.UserID, direct.ID, 1, "")
		if err != nil || len(page.Items) != 1 || page.NextCursor == "" || page.Items[0].ReplyTo == nil ||
			page.Items[0].ReplyTo.EncryptedContent == nil || *page.Items[0].ReplyTo.EncryptedContent != updated {
			t.Fatalf("reply preview did not reflect the edit: %+v, %v", page, err)
		}
		older, err := service.ListMessages(ctx, bob.UserID, direct.ID, 1, page.NextCursor)
		if err != nil || len(older.Items) != 1 || older.Items[0].ID != parent.ID || older.NextCursor != "" {
			t.Fatalf("wrong older history page: %+v, %v", older, err)
		}
		if err := service.DeleteMessage(ctx, bob.UserID, direct.ID, parent.ID, models.MessageDeleteScopeSelf); err != nil {
			t.Fatal(err)
		}
		hidden, err := service.ListMessages(ctx, bob.UserID, direct.ID, 10, "")
		if err != nil || len(hidden.Items) != 1 || hidden.Items[0].ReplyTo != nil {
			t.Fatalf("hidden message or its preview is visible: %+v, %v", hidden, err)
		}
		visible, err := service.ListMessages(ctx, alice.UserID, direct.ID, 10, "")
		if err != nil || len(visible.Items) != 2 || visible.Items[0].ReplyTo == nil {
			t.Fatalf("local deletion changed the sender's history: %+v, %v", visible, err)
		}
		if err := service.DeleteMessage(ctx, bob.UserID, direct.ID, answer.ID, models.MessageDeleteScopeEveryone); err != nil {
			t.Fatal(err)
		}
		visible, err = service.ListMessages(ctx, alice.UserID, direct.ID, 10, "")
		if err != nil || len(visible.Items) != 1 || visible.Items[0].ID != parent.ID {
			t.Fatalf("deleted answer is visible to recipient: %+v, %v", visible, err)
		}

		// Expire the message while the edit transaction is waiting for the room.
		tx, err := pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer tx.Rollback(ctx)
		if _, err := tx.Exec(ctx, "SELECT id FROM chat_rooms WHERE id = $1 FOR UPDATE", direct.ID); err != nil {
			t.Fatal(err)
		}
		result := make(chan error, 1)
		go func() {
			_, err := service.EditMessage(ctx, alice.UserID, direct.ID, parent.ID, "", &first)
			result <- err
		}()
		waitForBlockedTransaction(t, ctx, tx)
		if _, err := tx.Exec(ctx, "UPDATE chat_messages SET expires_at = statement_timestamp() WHERE id = $1", parent.ID); err != nil {
			t.Fatal(err)
		}
		if err := tx.Commit(ctx); err != nil {
			t.Fatal(err)
		}
		if err := <-result; !errors.Is(err, ErrNotFound) {
			t.Fatalf("edited a message after its deadline: %v", err)
		}
	})

	owner := testDevice(t, ctx, service, "owner")
	member := testDevice(t, ctx, service, "member")
	admin := testDevice(t, ctx, service, "admin")
	createName := "Study room"
	room, err := service.CreateRoom(ctx, owner.UserID, models.CreateRoomInput{
		Type: models.RoomTypeGroup, Name: &createName, MemberIDs: []string{member.UserID},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(room.Members) != 2 || room.Members[1].Role != models.RoomRoleOwner {
		t.Fatalf("initial room roles: %+v", room.Members)
	}
	if _, err := service.SetMessageTTL(ctx, member.UserID, room.ID, 300); !errors.Is(err, ErrForbidden) {
		t.Fatalf("member changed group TTL: %v", err)
	}

	initialEnvelope := testEnvelope(t, owner, owner, member)
	if _, err := service.SetMemberRole(ctx, owner.UserID, room.ID, admin.UserID, models.RoomRoleAdmin); err != nil {
		t.Fatal(err)
	}
	if _, err := service.RemoveMember(ctx, admin.UserID, room.ID, owner.UserID); !errors.Is(err, ErrForbidden) {
		t.Fatalf("admin removed owner: %v", err)
	}
	if _, err := service.RemoveMember(ctx, admin.UserID, room.ID, "outsider"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("removing a non-member should not emit a room event: %v", err)
	}
	if _, err := service.SetMemberRole(ctx, admin.UserID, room.ID, member.UserID, models.RoomRoleAdmin); !errors.Is(err, ErrForbidden) {
		t.Fatalf("admin promoted member: %v", err)
	}
	if _, err := service.SetMessageTTL(ctx, admin.UserID, room.ID, 300); err != nil {
		t.Fatal(err)
	}
	if _, err := service.SendMessage(ctx, owner.UserID, room.ID, models.SendMessageInput{EncryptedContent: &initialEnvelope}); !errors.Is(err, ErrConflict) {
		t.Fatalf("stale recipient set accepted: %v", err)
	}
	envelope := testEnvelope(t, owner, owner, member, admin)
	clientID := "unique-send"
	input := models.SendMessageInput{EncryptedContent: &envelope, ClientID: &clientID}
	message, err := service.SendMessage(ctx, owner.UserID, room.ID, input)
	if err != nil {
		t.Fatal(err)
	}
	if message.ExpiresAt == nil || message.ExpiresAt.Sub(message.CreatedAt) != 300*time.Second || message.Content != "" {
		t.Fatalf("sent message is missing expiry or stores plaintext: %+v", message)
	}
	retry, err := service.SendMessage(ctx, owner.UserID, room.ID, input)
	if err != nil || retry.ID != message.ID {
		t.Fatalf("retry returned %q, %v", retry.ID, err)
	}
	if _, err := service.EditMessage(ctx, admin.UserID, room.ID, message.ID, "", &envelope); !errors.Is(err, ErrForbidden) {
		t.Fatalf("admin edited owner message: %v", err)
	}
	if err := service.DeleteMessage(ctx, admin.UserID, room.ID, message.ID, models.MessageDeleteScopeEveryone); !errors.Is(err, ErrForbidden) {
		t.Fatalf("admin deleted owner message: %v", err)
	}
	edited, err := service.EditMessage(ctx, owner.UserID, room.ID, message.ID, "", &envelope)
	if err != nil || edited.EditedAt == nil || edited.ExpiresAt == nil || !edited.ExpiresAt.Equal(*message.ExpiresAt) {
		t.Fatalf("edit lost expiry or failed: %+v, %v", edited, err)
	}
	rooms, err := service.ListRooms(ctx, member.UserID, 10, "")
	if err != nil || len(rooms.Items) != 1 {
		t.Fatalf("list rooms: %+v, %v", rooms, err)
	}
	preview := rooms.Items[0].LastMessage
	if preview == nil || preview.EncryptedContent == nil || *preview.EncryptedContent != envelope || preview.ExpiresAt == nil {
		t.Fatalf("invalid room preview: %+v", preview)
	}

	t.Run("rooms beyond the first page", func(t *testing.T) {
		// All additional rooms have the same timestamp, including both sides
		// of the default 50-room boundary. Room ID breaks ties in the cursor.
		_, err := pool.Exec(ctx, `
			WITH rooms AS (
				INSERT INTO chat_rooms (id, type, name, created_by, created_at)
				SELECT gen_random_uuid(), 'group', 'Archive', $1, NOW() - INTERVAL '1 day'
				FROM generate_series(1, 51) RETURNING id
			)
			INSERT INTO chat_room_members (room_id, user_id, role)
			SELECT id, $1, 'owner' FROM rooms
		`, member.UserID)
		if err != nil {
			t.Fatal(err)
		}
		first, err := service.ListRooms(ctx, member.UserID, 0, "")
		if err != nil || len(first.Items) != 50 || first.Items[0].ID != room.ID || first.NextCursor == "" {
			t.Fatalf("first room page: count=%d, cursor=%q, err=%v", len(first.Items), first.NextCursor, err)
		}
		last, err := service.ListRooms(ctx, member.UserID, 0, first.NextCursor)
		if err != nil || len(last.Items) != 2 || last.NextCursor != "" {
			t.Fatalf("last room page: count=%d, cursor=%q, err=%v", len(last.Items), last.NextCursor, err)
		}
		archived := append(first.Items[1:], last.Items...)
		for i := 1; i < len(archived); i++ {
			if archived[i].ID >= archived[i-1].ID {
				t.Fatal("duplicate or misordered room across pages")
			}
		}
		newest, err := service.ListRooms(ctx, member.UserID, 1, "")
		activity, id, cursorErr := decodeCursor(newest.NextCursor)
		if err != nil || cursorErr != nil || activity == nil || !activity.Equal(message.CreatedAt) || id == nil || *id != room.ID {
			t.Fatalf("expected last visible message timestamp and room ID in cursor: %v, %v", err, cursorErr)
		}
		if _, err := service.ListRooms(ctx, member.UserID, 10, "bad-cursor"); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("invalid room cursor: %v", err)
		}
	})

	fileBytes := bytes.Repeat([]byte{0xab}, 33)
	uploaded, err := service.UploadMedia(ctx, owner.UserID, room.ID, "file", "encrypted.bin", "application/octet-stream", bytes.NewReader(fileBytes), true)
	if err != nil {
		t.Fatal(err)
	}
	fileMessage, err := service.SendMessage(ctx, owner.UserID, room.ID, models.SendMessageInput{
		EncryptedContent: &envelope, Kind: models.MessageKindFile,
		Attachments: []models.AttachmentInput{{
			Kind: uploaded.Kind, MediaKey: uploaded.MediaKey, MimeType: uploaded.MimeType,
			SizeBytes: uploaded.SizeBytes, FileName: uploaded.FileName,
		}},
	})
	if err != nil || len(fileMessage.Attachments) != 1 {
		t.Fatalf("send encrypted attachment: %+v, %v", fileMessage, err)
	}
	attachmentID := fileMessage.Attachments[0].ID
	_, object, err := service.OpenAttachment(ctx, member.UserID, room.ID, attachmentID)
	if err != nil {
		t.Fatal(err)
	}
	downloaded, err := io.ReadAll(object.Body)
	_ = object.Body.Close()
	if err != nil || !bytes.Equal(downloaded, fileBytes) {
		t.Fatalf("downloaded object: %v, %v", downloaded, err)
	}
	if _, err := service.AddReply(ctx, owner.UserID, room.ID, message.ID, fileMessage.ID); err != nil {
		t.Fatal(err)
	}
	history, err := service.ListMessages(ctx, member.UserID, room.ID, 10, "")
	if err != nil || len(history.Items) != 2 || history.Items[0].ID != fileMessage.ID {
		t.Fatalf("initial history: %+v, %v", history, err)
	}
	reply := history.Items[0].ReplyTo
	if reply == nil || reply.EncryptedContent == nil || *reply.EncryptedContent != envelope || reply.ExpiresAt == nil {
		t.Fatalf("invalid reply preview: %+v", reply)
	}

	memberEnvelope := testEnvelope(t, member, owner, member, admin)
	if _, err := service.SendMessage(ctx, member.UserID, room.ID, models.SendMessageInput{EncryptedContent: &memberEnvelope}); err != nil {
		t.Fatal(err)
	}
	if _, err := service.RemoveMember(ctx, admin.UserID, room.ID, member.UserID); err != nil {
		t.Fatal(err)
	}
	if _, err := service.ListMessages(ctx, member.UserID, room.ID, 10, ""); !errors.Is(err, ErrForbidden) {
		t.Fatalf("removed member retained read access: %v", err)
	}
	if _, err := service.GetRoomEncryptionKeys(ctx, member.UserID, room.ID); !errors.Is(err, ErrForbidden) {
		t.Fatalf("removed member retained directory access: %v", err)
	}
	directory, err := service.GetRoomEncryptionKeys(ctx, owner.UserID, room.ID)
	if err != nil || len(directory.Keys) != 2 || len(directory.HistoricalKeys) != 1 || directory.HistoricalKeys[0].KeyID != member.KeyID {
		t.Fatalf("historical room keys: %+v, %v", directory, err)
	}
	replacement := testDevice(t, ctx, service, owner.UserID)
	ownKeys, err := service.ListOwnEncryptionKeys(ctx, owner.UserID)
	if err != nil || len(ownKeys) != 2 || ownKeys[0].CreatedAt.IsZero() {
		t.Fatalf("own active device list: %+v, %v", ownKeys, err)
	}
	if err := service.RevokeEncryptionKey(ctx, admin.UserID, owner.KeyID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("another account revoked device: %v", err)
	}
	if err := service.RevokeEncryptionKey(ctx, owner.UserID, owner.KeyID); err != nil {
		t.Fatal(err)
	}
	if err := service.RegisterEncryptionKey(ctx, owner.UserID, owner.KeyID, owner.PublicKey); !errors.Is(err, ErrConflict) {
		t.Fatalf("revoked device re-advertised: %v", err)
	}
	directory, err = service.GetRoomEncryptionKeys(ctx, owner.UserID, room.ID)
	if err != nil || len(directory.Keys) != 2 || directory.Keys[1].KeyID != replacement.KeyID ||
		len(directory.HistoricalKeys) != 2 || directory.HistoricalKeys[1].KeyID != owner.KeyID {
		t.Fatalf("revoked encryption key directory: %+v, %v", directory, err)
	}
	staleEnvelope := testEnvelope(t, owner, owner, admin)
	if _, err := service.SendMessage(ctx, owner.UserID, room.ID, models.SendMessageInput{EncryptedContent: &staleEnvelope}); !errors.Is(err, ErrConflict) {
		t.Fatalf("revoked sender published new message: %v", err)
	}
	if _, err := pool.Exec(ctx, "UPDATE chat_messages SET expires_at = NOW() - INTERVAL '1 second' WHERE id IN ($1, $2)", message.ID, fileMessage.ID); err != nil {
		t.Fatal(err)
	}
	history, err = service.ListMessages(ctx, owner.UserID, room.ID, 10, "")
	if err != nil || len(history.Items) != 1 || history.Items[0].SenderID != member.UserID {
		t.Fatalf("expired message visible: %+v, %v", history, err)
	}
	if _, _, err := service.OpenAttachment(ctx, owner.UserID, room.ID, attachmentID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("expired attachment still downloadable: %v", err)
	}
	if err := service.cleanupExpired(ctx); err != nil {
		t.Fatal(err)
	}
	var redacted bool
	if err := pool.QueryRow(ctx, "SELECT deleted_at IS NOT NULL AND encrypted_content IS NULL FROM chat_messages WHERE id = $1", message.ID).Scan(&redacted); err != nil || !redacted {
		t.Fatalf("expired content retained: scrubbed=%t, err=%v", redacted, err)
	}
	remaining, err := http.Get(mediaServer.URL + "/files/" + uploaded.MediaKey)
	if err != nil {
		t.Fatal(err)
	}
	defer remaining.Body.Close()
	if remaining.StatusCode != http.StatusNotFound {
		t.Fatalf("expired media remains stored: %s", remaining.Status)
	}
}

func waitForBlockedTransaction(t *testing.T, ctx context.Context, tx pgx.Tx) {
	t.Helper()
	for {
		var blocked bool
		if err := tx.QueryRow(ctx, `
			SELECT EXISTS (SELECT 1 FROM pg_locks WHERE NOT granted AND pg_backend_pid() = ANY(pg_blocking_pids(pid)))
		`).Scan(&blocked); err != nil {
			t.Fatal(err)
		}
		if blocked {
			return
		}
		time.Sleep(time.Millisecond)
	}
}

type testPublisher struct{ deliveries []Delivery }

func (p *testPublisher) Publish(_ context.Context, delivery Delivery) error {
	p.deliveries = append(p.deliveries, delivery)
	return nil
}

func testDevice(t *testing.T, ctx context.Context, service *Service, userID string) models.EncryptionKey {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	spki, err := x509.MarshalPKIXPublicKey(&key.PublicKey)
	if err != nil {
		t.Fatal(err)
	}
	digest := sha256.Sum256(spki)
	result := models.EncryptionKey{
		UserID:    userID,
		KeyID:     base64URL.EncodeToString(digest[:]),
		PublicKey: base64URL.EncodeToString(spki),
	}
	if err := service.RegisterEncryptionKey(ctx, userID, result.KeyID, result.PublicKey); err != nil {
		t.Fatal(err)
	}
	return result
}

func testEnvelope(t *testing.T, sender models.EncryptionKey, keys ...models.EncryptionKey) string {
	t.Helper()
	iv := base64URL.EncodeToString(make([]byte, gcmIVLength))
	wrappedKey := base64URL.EncodeToString(make([]byte, aesKeyLength+gcmOverhead))
	recipients := make([]encryptedRecipient, len(keys))
	for i, key := range keys {
		recipients[i] = encryptedRecipient{KeyID: key.KeyID, IV: iv, Key: wrappedKey}
	}
	return encodeTestEnvelope(t, encryptedEnvelope{
		Version:         1,
		SenderKeyID:     sender.KeyID,
		SenderPublicKey: sender.PublicKey,
		Recipients:      recipients,
		IV:              iv,
		Data:            base64URL.EncodeToString(make([]byte, gcmOverhead+1)),
	})
}

type testMedia struct {
	mu      sync.Mutex
	objects map[string][]byte
}

func (m *testMedia) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	m.mu.Lock()
	defer m.mu.Unlock()
	key := strings.TrimPrefix(r.URL.Path, "/files/")
	switch r.Method {
	case http.MethodPost:
		file, _, err := r.FormFile("file")
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		defer file.Close()
		data, err := io.ReadAll(file)
		if err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		key = r.FormValue("key")
		m.objects[key] = data
		_ = json.NewEncoder(w).Encode(media.UploadResult{Key: key, Size: int64(len(data))})
	case http.MethodGet:
		data, exists := m.objects[key]
		if !exists {
			http.NotFound(w, r)
			return
		}
		_, _ = w.Write(data)
	case http.MethodDelete:
		delete(m.objects, key)
		w.WriteHeader(http.StatusNoContent)
	default:
		w.WriteHeader(http.StatusMethodNotAllowed)
	}
}
