package chat

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode"

	"github.com/crucified999/chat-service/internal/models"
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
	rooms     *repository.RoomRepository
	messages  *repository.MessageRepository
	publisher Publisher
}

func NewService(
	rooms *repository.RoomRepository,
	messages *repository.MessageRepository,
	publisher Publisher,
) *Service {
	return &Service{rooms: rooms, messages: messages, publisher: publisher}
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

	items, err := s.messages.List(ctx, roomID, limit+1, beforeTime, beforeID)
	if err != nil {
		return models.MessagePage{}, err
	}
	page := models.MessagePage{Items: items}
	if len(items) > limit {
		page.Items = items[:limit]
		last := page.Items[len(page.Items)-1]
		page.NextCursor = encodeCursor(last.CreatedAt, last.ID)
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
	case models.MessageKindText, models.MessageKindImage, models.MessageKindFile, models.MessageKindVoice:
	default:
		return models.Message{}, fmt.Errorf("%w: unsupported message kind", ErrInvalidInput)
	}
	if input.Kind == models.MessageKindText {
		if input.Content == "" || len([]rune(input.Content)) > 4000 {
			return models.Message{}, fmt.Errorf("%w: invalid content", ErrInvalidInput)
		}
	} else if len([]rune(input.Content)) > 4000 {
		return models.Message{}, fmt.Errorf("%w: invalid content", ErrInvalidInput)
	}

	message, err := s.messages.Save(ctx, roomID, userID, input)
	if err != nil {
		return models.Message{}, mapRepositoryError(err)
	}
	if err := s.publishRoomEvent(ctx, roomID, "message.created", message, ""); err != nil {
		return message, fmt.Errorf("publish message: %w", err)
	}
	return message, nil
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
