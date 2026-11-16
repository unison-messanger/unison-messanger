package chat

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"path"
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
	ErrInvalidInput = errors.New("invalid input")
	ErrForbidden    = errors.New("room access denied")
	ErrNotFound     = errors.New("resource not found")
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
}

func NewService(
	rooms *repository.RoomRepository,
	messages *repository.MessageRepository,
	presenceStore *presence.Store,
	publisher Publisher,
	mediaClient *media.Client,
	publicBase string,
) *Service {
	return &Service{
		rooms:      rooms,
		messages:   messages,
		presence:   presenceStore,
		publisher:  publisher,
		media:      mediaClient,
		publicBase: strings.TrimRight(strings.TrimSpace(publicBase), "/"),
	}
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
	default:
		return models.Room{}, fmt.Errorf("%w: unsupported room type", ErrInvalidInput)
	}

	room, err := s.rooms.Create(ctx, userID, input)
	if err != nil {
		return models.Room{}, mapRepositoryError(err)
	}
	return room, nil
}

func (s *Service) ListRooms(
	ctx context.Context,
	userID string,
	limit int,
) (models.RoomPage, error) {
	limit = normalizeLimit(limit, 50, 100)
	rooms, err := s.rooms.List(ctx, userID, limit)
	if err != nil {
		return models.RoomPage{}, err
	}
	return models.RoomPage{Items: rooms}, nil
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
	input.Content = strings.TrimSpace(input.Content)
	if input.Kind == "" {
		input.Kind = models.MessageKindText
	}
	switch input.Kind {
	case models.MessageKindText, models.MessageKindImage, models.MessageKindVideo,
		models.MessageKindFile, models.MessageKindVoice:
	default:
		return models.Message{}, fmt.Errorf("%w: unsupported message kind", ErrInvalidInput)
	}
	if input.Kind == models.MessageKindText {
		if input.Content == "" || len([]rune(input.Content)) > 4000 {
			return models.Message{}, fmt.Errorf("%w: invalid content", ErrInvalidInput)
		}
		if len(input.Attachments) > 0 {
			return models.Message{}, fmt.Errorf("%w: text messages cannot have attachments", ErrInvalidInput)
		}
	} else {
		if len([]rune(input.Content)) > 4000 {
			return models.Message{}, fmt.Errorf("%w: invalid content", ErrInvalidInput)
		}
		attachments, err := s.normalizeAttachments(roomID, userID, input.Kind, input.Attachments)
		if err != nil {
			return models.Message{}, err
		}
		input.Attachments = attachments
	}

	message, err := s.messages.Save(ctx, roomID, userID, input)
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
	roomType, err := s.rooms.GetType(ctx, roomID)
	if err != nil {
		return mapRepositoryError(err)
	}
	if roomType != models.RoomTypeDirect {
		return ErrForbidden
	}
	if err := s.messages.DeleteForEveryone(ctx, roomID, messageID); err != nil {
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
	if err := s.messages.RemoveReaction(ctx, roomID, userID, messageID, reactionStr); err != nil {
		return mapRepositoryError(err)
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
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return models.MessageReply{}, err
	}
	reply, err := s.messages.AddReply(ctx, roomID, userID, messageID, replyID)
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

func (s *Service) UploadMedia(
	ctx context.Context,
	userID, roomID, kind, filename, contentType string,
	body io.Reader,
	_ int64,
	width, height, durationMs *int,
) (models.UploadMediaResult, error) {
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return models.UploadMediaResult{}, err
	}
	if !s.media.Enabled() {
		return models.UploadMediaResult{}, fmt.Errorf("%w: media uploads are unavailable", ErrInvalidInput)
	}
	kind = strings.TrimSpace(kind)
	switch kind {
	case models.MessageKindImage, models.MessageKindVideo, models.MessageKindFile:
	default:
		return models.UploadMediaResult{}, fmt.Errorf("%w: unsupported media kind", ErrInvalidInput)
	}
	contentType = strings.TrimSpace(strings.Split(contentType, ";")[0])
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	if err := validateMimeForKind(kind, contentType); err != nil {
		return models.UploadMediaResult{}, err
	}

	payload, err := io.ReadAll(io.LimitReader(body, models.MaxAttachmentBytes+1))
	if err != nil {
		return models.UploadMediaResult{}, fmt.Errorf("read upload body: %w", err)
	}
	if len(payload) == 0 {
		return models.UploadMediaResult{}, fmt.Errorf("%w: empty file", ErrInvalidInput)
	}
	if len(payload) > models.MaxAttachmentBytes {
		return models.UploadMediaResult{}, fmt.Errorf("%w: invalid file size", ErrInvalidInput)
	}
	size := int64(len(payload))

	filename = sanitizeFileName(filename)
	ext := path.Ext(filename)
	objectID := uuid.NewString()
	key := fmt.Sprintf("chats/%s/%s/%s%s", roomID, userID, objectID, ext)

	uploaded, err := s.media.Upload(ctx, userID, key, filename, contentType, bytes.NewReader(payload))
	if err != nil {
		return models.UploadMediaResult{}, fmt.Errorf("upload media: %w", err)
	}
	if uploaded.ContentType == "" {
		uploaded.ContentType = contentType
	}
	if uploaded.Size <= 0 {
		uploaded.Size = size
	}

	return models.UploadMediaResult{
		MediaKey:   uploaded.Key,
		Kind:       kind,
		MimeType:   uploaded.ContentType,
		SizeBytes:  uploaded.Size,
		FileName:   &filename,
		Width:      width,
		Height:     height,
		DurationMs: durationMs,
	}, nil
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

func (s *Service) normalizeAttachments(
	roomID, userID, messageKind string,
	input []models.AttachmentInput,
) ([]models.AttachmentInput, error) {
	if len(input) == 0 {
		return nil, fmt.Errorf("%w: attachments required", ErrInvalidInput)
	}
	if len(input) > 10 {
		return nil, fmt.Errorf("%w: too many attachments", ErrInvalidInput)
	}
	prefix := fmt.Sprintf("chats/%s/%s/", roomID, userID)
	result := make([]models.AttachmentInput, 0, len(input))
	for _, item := range input {
		item.Kind = strings.TrimSpace(item.Kind)
		item.MediaKey = strings.TrimSpace(item.MediaKey)
		item.MimeType = strings.TrimSpace(strings.Split(item.MimeType, ";")[0])
		if item.Kind == "" {
			item.Kind = messageKind
		}
		if item.Kind != messageKind {
			return nil, fmt.Errorf("%w: attachment kind mismatch", ErrInvalidInput)
		}
		switch item.Kind {
		case models.MessageKindImage, models.MessageKindVideo, models.MessageKindFile, models.MessageKindVoice:
		default:
			return nil, fmt.Errorf("%w: unsupported attachment kind", ErrInvalidInput)
		}
		if item.MediaKey == "" || strings.Contains(item.MediaKey, "..") ||
			!strings.HasPrefix(item.MediaKey, prefix) {
			return nil, fmt.Errorf("%w: invalid media key", ErrInvalidInput)
		}
		if item.MimeType == "" {
			return nil, fmt.Errorf("%w: mime type required", ErrInvalidInput)
		}
		if err := validateMimeForKind(item.Kind, item.MimeType); err != nil {
			return nil, err
		}
		if item.SizeBytes <= 0 || item.SizeBytes > models.MaxAttachmentBytes {
			return nil, fmt.Errorf("%w: invalid attachment size", ErrInvalidInput)
		}
		if item.FileName != nil {
			name := sanitizeFileName(*item.FileName)
			item.FileName = &name
		}
		if item.DurationMs != nil && (*item.DurationMs <= 0 || *item.DurationMs > 600000) {
			return nil, fmt.Errorf("%w: invalid duration", ErrInvalidInput)
		}
		if item.Width != nil && *item.Width <= 0 {
			return nil, fmt.Errorf("%w: invalid width", ErrInvalidInput)
		}
		if item.Height != nil && *item.Height <= 0 {
			return nil, fmt.Errorf("%w: invalid height", ErrInvalidInput)
		}
		result = append(result, item)
	}
	return result, nil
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

func validateMimeForKind(kind, mimeType string) error {
	normalized := strings.ToLower(mimeType)
	switch kind {
	case models.MessageKindImage:
		if !strings.HasPrefix(normalized, "image/") {
			return fmt.Errorf("%w: image mime type required", ErrInvalidInput)
		}
	case models.MessageKindVideo:
		if !strings.HasPrefix(normalized, "video/") {
			return fmt.Errorf("%w: video mime type required", ErrInvalidInput)
		}
	case models.MessageKindVoice:
		if !strings.HasPrefix(normalized, "audio/") {
			return fmt.Errorf("%w: audio mime type required", ErrInvalidInput)
		}
	case models.MessageKindFile:
		// Documents and any binary payload are allowed.
	}
	return nil
}

func sanitizeFileName(value string) string {
	name := path.Base(strings.ReplaceAll(strings.TrimSpace(value), "\\", "/"))
	if name == "" || name == "." || name == ".." {
		return "file"
	}
	if len([]rune(name)) > 255 {
		runes := []rune(name)
		name = string(runes[:255])
	}
	return name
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

type messageCursor struct {
	CreatedAt time.Time `json:"created_at"`
	ID        string    `json:"id"`
}

func encodeCursor(createdAt time.Time, id string) string {
	raw, _ := json.Marshal(messageCursor{CreatedAt: createdAt, ID: id})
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
	var cursor messageCursor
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
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	return err
}

func validUserID(value string) bool {
	if value == "" || len(value) > 128 || strings.TrimSpace(value) != value {
		return false
	}
	for _, character := range value {
		if unicode.IsControl(character) || unicode.IsSpace(character) {
			return false
		}
	}
	return true
}
