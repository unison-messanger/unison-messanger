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
	service := NewService(roomRepository, messageRepository, nil, publisher, media.NewClient(mediaServer.URL, "test-ticket"), "")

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
	rooms, err := service.ListRooms(ctx, member.UserID, 10)
	if err != nil || len(rooms.Items) != 1 {
		t.Fatalf("list rooms: %+v, %v", rooms, err)
	}
	preview := rooms.Items[0].LastMessage
	if preview == nil || preview.EncryptedContent == nil || *preview.EncryptedContent != envelope || preview.ExpiresAt == nil {
		t.Fatalf("invalid room preview: %+v", preview)
	}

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

type testPublisher struct{}

func (*testPublisher) Publish(_ context.Context, _ Delivery) error { return nil }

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
