package chat

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"slices"
	"strings"
	"time"
	"unicode"

	"github.com/crucified999/chat-service/internal/media"
	"github.com/crucified999/chat-service/internal/models"
	"github.com/crucified999/chat-service/internal/presence"
	"github.com/crucified999/chat-service/internal/repository"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

var (
	ErrInvalidInput  = errors.New("invalid input")
	ErrForbidden     = errors.New("room access denied")
	ErrNotFound      = errors.New("resource not found")
	ErrConflict      = errors.New("conflict")
	ErrGroupContacts = errors.New("group members must be saved contacts")
)

type Delivery struct {
	EventID    string          `json:"event_id"`
	Recipients []string        `json:"recipients"`
	Payload    json.RawMessage `json:"payload"`
}

type Publisher interface {
	Publish(context.Context, Delivery) error
}

type Service struct {
	rooms      *repository.RoomRepository
	messages   *repository.MessageRepository
	presence   *presence.Store
	publisher  Publisher
	media      *media.Client
	publicBase string
	contacts   ContactDirectory
}

type ContactDirectory interface {
	ContainsAll(context.Context, string, []string) (bool, error)
}

type ServiceOption func(*Service)

func WithContacts(directory ContactDirectory) ServiceOption {
	return func(service *Service) { service.contacts = directory }
}

func NewService(
	rooms *repository.RoomRepository,
	messages *repository.MessageRepository,
	presenceStore *presence.Store,
	publisher Publisher,
	mediaClient *media.Client,
	publicBase string,
	options ...ServiceOption,
) *Service {
	service := &Service{
		rooms:      rooms,
		messages:   messages,
		presence:   presenceStore,
		publisher:  publisher,
		media:      mediaClient,
		publicBase: strings.TrimRight(strings.TrimSpace(publicBase), "/"),
	}
	for _, option := range options {
		option(service)
	}
	return service
}

func (s *Service) CreateRoom(
	ctx context.Context,
	userID string,
	input models.CreateRoomInput,
) (models.Room, error) {
	input.Type = strings.TrimSpace(input.Type)
	input.MemberIDs = withoutValue(unique(input.MemberIDs), userID)
	if !validUserID(userID) {
		return models.Room{}, fmt.Errorf("%w: invalid user id", ErrInvalidInput)
	}
	for _, memberID := range input.MemberIDs {
		if !validUserID(memberID) {
			return models.Room{}, fmt.Errorf("%w: invalid member id", ErrInvalidInput)
		}
	}

	switch input.Type {
	case models.RoomTypeDirect:
		if len(input.MemberIDs) != 1 {
			return models.Room{}, fmt.Errorf(
				"%w: direct room requires exactly one other member",
				ErrInvalidInput,
			)
		}
		input.Name = nil
	case models.RoomTypeGroup:
		if len(input.MemberIDs) < 1 || len(input.MemberIDs) > 255 {
			return models.Room{}, fmt.Errorf(
				"%w: group room requires between 1 and 255 other members",
				ErrInvalidInput,
			)
		}
		if input.Name == nil || len(strings.TrimSpace(*input.Name)) == 0 ||
			len([]rune(strings.TrimSpace(*input.Name))) > 100 {
			return models.Room{}, fmt.Errorf("%w: invalid group name", ErrInvalidInput)
		}
		name := strings.TrimSpace(*input.Name)
		input.Name = &name
		if s.contacts == nil {
			return models.Room{}, errors.New("contact directory is unavailable")
		}
		allowed, err := s.contacts.ContainsAll(ctx, userID, input.MemberIDs)
		if err != nil {
			return models.Room{}, fmt.Errorf("verify group contacts: %w", err)
		}
		if !allowed {
			return models.Room{}, ErrGroupContacts
		}
	default:
		return models.Room{}, fmt.Errorf("%w: unsupported room type", ErrInvalidInput)
	}

	room, err := s.rooms.Create(ctx, userID, input)
	if err != nil {
		return models.Room{}, mapRepositoryError(err)
	}
	// The room is already persisted. A retry must not create another group on a publish failure.
	_ = s.publishRoomEvent(ctx, room.ID, "room.updated", roomEvent(room.ID), userID)
	return room, nil
}

func (s *Service) ListRooms(
	ctx context.Context,
	userID string,
	limit int,
	cursor string,
) (models.RoomPage, error) {
	limit = normalizeLimit(limit, 50, 100)
	beforeTime, beforeID, err := decodeCursor(cursor)
	if err != nil {
		return models.RoomPage{}, fmt.Errorf("%w: invalid room cursor", ErrInvalidInput)
	}
	rooms, err := s.rooms.List(ctx, userID, limit+1, beforeTime, beforeID)
	if err != nil {
		return models.RoomPage{}, err
	}
	page := models.RoomPage{Items: rooms}
	if len(rooms) > limit {
		page.Items = rooms[:limit]
		last := page.Items[limit-1]
		activity := last.CreatedAt
		if last.LastMessage != nil {
			activity = last.LastMessage.CreatedAt
		}
		page.NextCursor = encodeCursor(activity, last.ID)
	}
	return page, nil
}

func (s *Service) ListMessages(
	ctx context.Context,
	userID, roomID string,
	limit int,
	cursor string,
) (models.MessagePage, error) {
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return models.MessagePage{}, err
	}

	limit = normalizeLimit(limit, 50, 100)
	beforeTime, beforeID, err := decodeCursor(cursor)
	if err != nil {
		return models.MessagePage{}, fmt.Errorf("%w: invalid cursor", ErrInvalidInput)
	}

	items, err := s.messages.List(ctx, roomID, userID, limit+1, beforeTime, beforeID)
	if err != nil {
		return models.MessagePage{}, err
	}
	page := models.MessagePage{Items: items}
	if len(items) > limit {
		page.Items = items[:limit]
		last := page.Items[len(page.Items)-1]
		page.NextCursor = encodeCursor(last.CreatedAt, last.ID)
	}
	for index := range page.Items {
		s.enrichMessage(&page.Items[index])
	}
	return page, nil
}

func (s *Service) SendMessage(
	ctx context.Context,
	userID, roomID string,
	input models.SendMessageInput,
) (models.Message, error) {
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return models.Message{}, err
	}
	if input.ClientID != nil {
		value := strings.TrimSpace(*input.ClientID)
		if value == "" || len(value) > 128 {
			return models.Message{}, fmt.Errorf("%w: invalid client id", ErrInvalidInput)
		}
		input.ClientID = &value
	}
	encryptionRecipients, err := validateEncryptedContent(input.Content, input.EncryptedContent)
	if err != nil {
		return models.Message{}, err
	}
	if len(input.Reactions) != 0 {
		return models.Message{}, fmt.Errorf("%w: reactions must be sent separately", ErrInvalidInput)
	}
	if input.Kind == "" {
		input.Kind = models.MessageKindText
	}
	switch input.Kind {
	case models.MessageKindText:
		if len(input.Attachments) != 0 {
			return models.Message{}, fmt.Errorf("%w: text messages cannot have attachments", ErrInvalidInput)
		}
	case models.MessageKindFile:
		if err := validateEncryptedAttachments(roomID, userID, input.Attachments); err != nil {
			return models.Message{}, err
		}
	default:
		return models.Message{}, fmt.Errorf("%w: unsupported encrypted message kind", ErrInvalidInput)
	}

	message, err := s.messages.Save(ctx, roomID, userID, input, encryptionRecipients)
	if err != nil {
		return models.Message{}, mapRepositoryError(err)
	}
	recipients, err := s.messages.VisibleParticipants(ctx, roomID, message.ID)
	if err != nil {
		return models.Message{}, err
	}
	if !slices.Contains(recipients, userID) {
		return models.Message{}, ErrNotFound
	}
	s.enrichMessage(&message)
	if err := s.publishEvent(ctx, recipients, "message.created", message); err != nil {
		return message, fmt.Errorf("publish message: %w", err)
	}
	return message, nil
}

func (s *Service) EditMessage(ctx context.Context, userID, roomID, messageID, content string, encrypted *string) (models.Message, error) {
	roomUUID, err := uuid.Parse(roomID)
	if err != nil {
		return models.Message{}, fmt.Errorf("%w: invalid room id", ErrInvalidInput)
	}
	messageUUID, err := uuid.Parse(messageID)
	if err != nil {
		return models.Message{}, fmt.Errorf("%w: invalid message id", ErrInvalidInput)
	}
	recipients, err := validateEncryptedContent(content, encrypted)
	if err != nil {
		return models.Message{}, err
	}
	message, err := s.messages.Edit(ctx, roomUUID.String(), userID, messageUUID.String(), *encrypted, recipients)
	if err != nil {
		return models.Message{}, mapRepositoryError(err)
	}
	return message, s.publishMessageEvent(ctx, message.RoomID, message.ID, "message.updated", message, "")
}

func (s *Service) DeleteMessage(ctx context.Context, userID, roomID, messageID, scope string) error {
	roomUUID, err := uuid.Parse(roomID)
	if err != nil {
		return fmt.Errorf("%w: invalid room id", ErrInvalidInput)
	}
	messageUUID, err := uuid.Parse(messageID)
	if err != nil {
		return fmt.Errorf("%w: invalid message id", ErrInvalidInput)
	}
	if scope != models.MessageDeleteScopeSelf && scope != models.MessageDeleteScopeEveryone {
		return fmt.Errorf("%w: invalid deletion scope", ErrInvalidInput)
	}
	roomID = roomUUID.String()
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return err
	}

	messageID = messageUUID.String()
	data := map[string]string{"room_id": roomID, "message_id": messageID}
	if scope == models.MessageDeleteScopeSelf {
		if err := s.messages.Hide(ctx, roomID, userID, messageID); err != nil {
			return mapRepositoryError(err)
		}
		return s.publishEvent(ctx, []string{userID}, "message.deleted", data)
	}
	if err := s.messages.DeleteForEveryone(ctx, roomID, userID, messageID); err != nil {
		return mapRepositoryError(err)
	}
	return s.publishRoomEvent(ctx, roomID, "message.deleted", data, "")
}

func (s *Service) SetTyping(
	ctx context.Context,
	userID, roomID string,
	isTyping bool,
) error {
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return err
	}
	return s.publishRoomEvent(ctx, roomID, "typing.updated", map[string]any{
		"room_id":   roomID,
		"user_id":   userID,
		"is_typing": isTyping,
	}, userID)
}

func (s *Service) AddReaction(
	ctx context.Context,
	userID, roomID, messageID, reactionStr string,
) (models.MessageReaction, error) {
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return models.MessageReaction{}, err
	}
	reaction, err := s.messages.AddReaction(ctx, roomID, userID, messageID, reactionStr)
	if err != nil {
		return models.MessageReaction{}, mapRepositoryError(err)
	}
	if err := s.publishMessageEvent(ctx, roomID, messageID, "reaction.updated", map[string]any{
		"room_id":    roomID,
		"message_id": reaction.MessageID,
		"user_id":    reaction.UserID,
		"reaction":   reaction.Reaction,
		"created_at": reaction.CreatedAt.UTC().Format(time.RFC3339Nano),
	}, userID); err != nil {
		return reaction, fmt.Errorf("publish reaction: %w", err)
	}
	return reaction, nil
}

func (s *Service) RemoveReaction(
	ctx context.Context,
	userID, roomID, messageID, reactionStr string,
) error {
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return err
	}
	changed, err := s.messages.RemoveReaction(ctx, roomID, userID, messageID, reactionStr)
	if err != nil {
		return mapRepositoryError(err)
	}
	if !changed {
		// A stale client can remove a reaction that has already been replaced.
		return nil
	}
	if err := s.publishMessageEvent(ctx, roomID, messageID, "reaction.updated", map[string]any{
		"room_id":    roomID,
		"message_id": messageID,
		"user_id":    userID,
		"reaction":   "",
		"created_at": time.Now().UTC().Format(time.RFC3339Nano),
	}, userID); err != nil {
		return fmt.Errorf("publish reaction: %w", err)
	}
	return nil
}

func (s *Service) AddReply(
	ctx context.Context,
	userID, roomID, messageID, replyID string,
) (models.MessageReply, error) {
	parent, err := uuid.Parse(messageID)
	if err != nil {
		return models.MessageReply{}, fmt.Errorf("%w: invalid message id", ErrInvalidInput)
	}
	child, err := uuid.Parse(replyID)
	if err != nil || parent == child {
		return models.MessageReply{}, fmt.Errorf("%w: invalid reply id", ErrInvalidInput)
	}
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return models.MessageReply{}, err
	}
	reply, err := s.messages.AddReply(ctx, roomID, userID, parent.String(), child.String())
	if err != nil {
		return models.MessageReply{}, mapRepositoryError(err)
	}
	if err := s.publishMessageEvent(ctx, roomID, messageID, "reply.updated", map[string]any{
		"room_id":    roomID,
		"message_id": reply.MessageID,
		"user_id":    userID,
		"reply_id":   reply.ReplyID,
		"created_at": reply.CreatedAt.UTC().Format(time.RFC3339Nano),
	}, userID); err != nil {
		return reply, fmt.Errorf("publish reply: %w", err)
	}
	return reply, nil
}

const (
	encryptedFileName = "encrypted.bin"
	encryptedMIMEType = "application/octet-stream"
)

func (s *Service) UploadMedia(
	ctx context.Context,
	userID, roomID, kind, filename, contentType string,
	body io.Reader,
	encrypted bool,
) (models.UploadMediaResult, error) {
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return models.UploadMediaResult{}, err
	}
	if !s.media.Enabled() {
		return models.UploadMediaResult{}, fmt.Errorf("%w: media uploads are unavailable", ErrInvalidInput)
	}
	if !encrypted || kind != models.MessageKindFile || filename != encryptedFileName || contentType != encryptedMIMEType {
		return models.UploadMediaResult{}, fmt.Errorf("%w: encrypted attachment required", ErrInvalidInput)
	}

	payload, err := io.ReadAll(io.LimitReader(body, models.MaxAttachmentBytes+1))
	if err != nil {
		return models.UploadMediaResult{}, fmt.Errorf("read upload body: %w", err)
	}
	if len(payload) <= gcmOverhead || len(payload) > models.MaxAttachmentBytes {
		return models.UploadMediaResult{}, fmt.Errorf("%w: invalid encrypted file size", ErrInvalidInput)
	}
	size := int64(len(payload))
	key := fmt.Sprintf("chats/%s/%s/%s", roomID, userID, uuid.NewString())

	uploaded, err := s.media.Upload(ctx, userID, key, filename, contentType, bytes.NewReader(payload))
	if err != nil {
		return models.UploadMediaResult{}, fmt.Errorf("upload media: %w", err)
	}
	if uploaded.Key != key || uploaded.Size != size {
		return models.UploadMediaResult{}, errors.Join(errors.New("media upload metadata mismatch"), s.discardUpload(ctx, userID, key))
	}
	if err := s.messages.RegisterUpload(ctx, roomID, userID, key, size); err != nil {
		return models.UploadMediaResult{}, errors.Join(mapRepositoryError(err), s.discardUpload(ctx, userID, key))
	}

	return models.UploadMediaResult{
		MediaKey:  key,
		Kind:      kind,
		MimeType:  contentType,
		SizeBytes: size,
		FileName:  &filename,
	}, nil
}

func (s *Service) discardUpload(ctx context.Context, userID, key string) error {
	deleteCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer cancel()
	return s.media.Delete(deleteCtx, userID, key)
}

func (s *Service) OpenAttachment(
	ctx context.Context,
	userID, roomID, attachmentID string,
) (models.MessageAttachment, media.Object, error) {
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return models.MessageAttachment{}, media.Object{}, err
	}
	attachment, err := s.messages.GetAttachment(ctx, roomID, userID, attachmentID)
	if err != nil {
		return models.MessageAttachment{}, media.Object{}, mapRepositoryError(err)
	}
	object, err := s.media.Download(ctx, userID, attachment.MediaKey)
	if err != nil {
		if strings.Contains(err.Error(), "not found") {
			return models.MessageAttachment{}, media.Object{}, ErrNotFound
		}
		return models.MessageAttachment{}, media.Object{}, err
	}
	s.enrichAttachment(roomID, &attachment)
	return attachment, object, nil
}

func validateEncryptedAttachments(roomID, userID string, items []models.AttachmentInput) error {
	if len(items) == 0 || len(items) > 10 {
		return fmt.Errorf("%w: invalid attachment count", ErrInvalidInput)
	}
	prefix := fmt.Sprintf("chats/%s/%s/", roomID, userID)
	uniqueKeys := make(map[string]struct{}, len(items))
	for _, item := range items {
		if !strings.HasPrefix(item.MediaKey, prefix) {
			return fmt.Errorf("%w: invalid media key", ErrInvalidInput)
		}
		if _, err := uuid.Parse(strings.TrimPrefix(item.MediaKey, prefix)); err != nil {
			return fmt.Errorf("%w: invalid media key", ErrInvalidInput)
		}
		if _, exists := uniqueKeys[item.MediaKey]; exists {
			return fmt.Errorf("%w: duplicate encrypted attachment", ErrInvalidInput)
		}
		uniqueKeys[item.MediaKey] = struct{}{}
		if item.Kind != models.MessageKindFile || item.MimeType != encryptedMIMEType ||
			item.FileName == nil || *item.FileName != encryptedFileName ||
			item.SizeBytes <= gcmOverhead || item.SizeBytes > models.MaxAttachmentBytes ||
			item.Width != nil || item.Height != nil || item.DurationMs != nil {
			return fmt.Errorf("%w: invalid encrypted attachment", ErrInvalidInput)
		}
	}
	return nil
}

func (s *Service) enrichMessage(message *models.Message) {
	for index := range message.Attachments {
		s.enrichAttachment(message.RoomID, &message.Attachments[index])
	}
}

func (s *Service) enrichAttachment(roomID string, attachment *models.MessageAttachment) {
	url := fmt.Sprintf(
		"%s/v1/rooms/%s/attachments/%s",
		s.publicBase,
		roomID,
		attachment.ID,
	)
	attachment.URL = &url
}

func (s *Service) HandleConnect(
	ctx context.Context,
	userID, sessionID string,
) ([]presence.Status, error) {
	becameOnline, err := s.presence.TouchOnline(ctx, userID, sessionID)
	if err != nil {
		return nil, err
	}
	if becameOnline {
		if err := s.publishPresence(ctx, userID, true, nil); err != nil {
			return nil, err
		}
	}

	contactIDs, err := s.rooms.ListContactIDs(ctx, userID)
	if err != nil {
		return nil, err
	}
	return s.presence.GetMany(ctx, contactIDs)
}

func (s *Service) HandleDisconnect(ctx context.Context, userID, sessionID string) error {
	becameOffline, lastSeen, err := s.presence.Leave(ctx, userID, sessionID)
	if err != nil {
		return err
	}
	if !becameOffline {
		return nil
	}
	return s.publishPresence(ctx, userID, false, &lastSeen)
}

func (s *Service) publishPresence(
	ctx context.Context,
	userID string,
	online bool,
	lastSeen *time.Time,
) error {
	recipients, err := s.rooms.ListContactIDs(ctx, userID)
	if err != nil {
		return err
	}
	if len(recipients) == 0 {
		return nil
	}
	data := map[string]any{
		"user_id": userID,
		"online":  online,
	}
	if lastSeen != nil {
		data["last_seen"] = lastSeen.UTC().Format(time.RFC3339Nano)
	}
	payload, err := json.Marshal(map[string]any{"type": "presence.updated", "data": data})
	if err != nil {
		return err
	}
	return s.publisher.Publish(ctx, Delivery{
		EventID:    uuid.NewString(),
		Recipients: recipients,
		Payload:    payload,
	})
}

func (s *Service) MarkRead(
	ctx context.Context,
	userID, roomID, messageID string,
) error {
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return err
	}
	readAt, err := s.messages.MarkRead(ctx, roomID, userID, messageID)
	if err != nil {
		return mapRepositoryError(err)
	}
	return s.publishRoomEvent(ctx, roomID, "message.read", map[string]any{
		"room_id":    roomID,
		"message_id": messageID,
		"user_id":    userID,
		"read_at":    readAt,
	}, "")
}

func (s *Service) requireMember(ctx context.Context, roomID, userID string) error {
	if _, err := uuid.Parse(roomID); err != nil {
		return fmt.Errorf("%w: invalid room id", ErrInvalidInput)
	}
	member, err := s.rooms.IsMember(ctx, roomID, userID)
	if err != nil {
		return err
	}
	if !member {
		return ErrForbidden
	}
	return nil
}

func (s *Service) publishRoomEvent(
	ctx context.Context,
	roomID, eventType string,
	data any,
	excludeUserID string,
) error {
	recipients, err := s.rooms.GetRoomParticipants(ctx, roomID)
	if err != nil {
		return err
	}
	if excludeUserID != "" {
		recipients = withoutValue(recipients, excludeUserID)
	}
	return s.publishEvent(ctx, recipients, eventType, data)
}

func (s *Service) publishMessageEvent(ctx context.Context, roomID, messageID, eventType string, data any, excludeUserID string) error {
	recipients, err := s.messages.VisibleParticipants(ctx, roomID, messageID)
	if err != nil {
		return err
	}
	return s.publishEvent(ctx, withoutValue(recipients, excludeUserID), eventType, data)
}

func (s *Service) publishEvent(ctx context.Context, recipients []string, eventType string, data any) error {
	payload, err := json.Marshal(map[string]any{"type": eventType, "data": data})
	if err != nil {
		return err
	}
	return s.publisher.Publish(ctx, Delivery{
		EventID:    uuid.NewString(),
		Recipients: recipients,
		Payload:    payload,
	})
}

type pageCursor struct {
	CreatedAt time.Time `json:"created_at"`
	ID        string    `json:"id"`
}

func encodeCursor(createdAt time.Time, id string) string {
	raw, _ := json.Marshal(pageCursor{CreatedAt: createdAt, ID: id})
	return base64.RawURLEncoding.EncodeToString(raw)
}

func decodeCursor(value string) (*time.Time, *string, error) {
	if value == "" {
		return nil, nil, nil
	}
	raw, err := base64.RawURLEncoding.DecodeString(value)
	if err != nil {
		return nil, nil, err
	}
	var cursor pageCursor
	if err := json.Unmarshal(raw, &cursor); err != nil {
		return nil, nil, err
	}
	if cursor.CreatedAt.IsZero() {
		return nil, nil, errors.New("empty cursor timestamp")
	}
	if _, err := uuid.Parse(cursor.ID); err != nil {
		return nil, nil, err
	}
	return &cursor.CreatedAt, &cursor.ID, nil
}

func normalizeLimit(value, defaultValue, maximum int) int {
	if value <= 0 {
		return defaultValue
	}
	if value > maximum {
		return maximum
	}
	return value
}

func unique(values []string) []string {
	seen := make(map[string]struct{}, len(values))
	result := make([]string, 0, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value == "" {
			continue
		}
		if _, exists := seen[value]; exists {
			continue
		}
		seen[value] = struct{}{}
		result = append(result, value)
	}
	return result
}

func withoutValue(values []string, excluded string) []string {
	result := make([]string, 0, len(values))
	for _, value := range values {
		if value != excluded {
			result = append(result, value)
		}
	}
	return result
}

func mapRepositoryError(err error) error {
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		return ErrNotFound
	case errors.Is(err, repository.ErrAccessDenied):
		return ErrForbidden
	case errors.Is(err, repository.ErrRoomFull):
		return fmt.Errorf("%w: %s", ErrInvalidInput, err)
	case errors.Is(err, repository.ErrKeysChanged), errors.Is(err, repository.ErrDeviceKeyLimit), errors.Is(err, repository.ErrKeyRevoked):
		return fmt.Errorf("%w: %s", ErrConflict, err)
	default:
		return err
	}
}

func validUserID(value string) bool {
	if value == "" || len(value) > 128 || strings.TrimSpace(value) != value || strings.ContainsAny(value, "/\\:") {
		return false
	}
	for _, character := range value {
		if unicode.IsControl(character) || unicode.IsSpace(character) {
			return false
		}
	}
	return true
}
