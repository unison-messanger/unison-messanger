package chat

import (
	"context"
	"errors"
	"fmt"

	"github.com/crucified999/chat-service/internal/models"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

func (s *Service) GetRoom(ctx context.Context, userID, roomID string) (models.Room, error) {
	if _, err := uuid.Parse(roomID); err != nil {
		return models.Room{}, fmt.Errorf("%w: invalid room id", ErrInvalidInput)
	}
	room, err := s.rooms.Get(ctx, roomID, userID)
	if errors.Is(err, pgx.ErrNoRows) {
		return models.Room{}, ErrForbidden
	}
	return room, err
}

func (s *Service) SetMemberRole(ctx context.Context, userID, roomID, memberID, role string) (models.Room, error) {
	if role != models.RoomRoleMember && role != models.RoomRoleAdmin {
		return models.Room{}, fmt.Errorf("%w: invalid group member role", ErrInvalidInput)
	}
	return s.updateMember(ctx, userID, roomID, memberID, role)
}

func (s *Service) RemoveMember(ctx context.Context, userID, roomID, memberID string) (models.Room, error) {
	return s.updateMember(ctx, userID, roomID, memberID, "")
}

func (s *Service) updateMember(ctx context.Context, userID, roomID, memberID, role string) (models.Room, error) {
	roomUUID, err := uuid.Parse(roomID)
	if err != nil || !validUserID(memberID) {
		return models.Room{}, fmt.Errorf("%w: invalid room or member id", ErrInvalidInput)
	}
	roomID = roomUUID.String()
	if err := s.rooms.UpdateMember(ctx, roomID, userID, memberID, role); err != nil {
		return models.Room{}, mapRepositoryError(err)
	}
	room, err := s.GetRoom(ctx, userID, roomID)
	if err != nil {
		return models.Room{}, err
	}
	if err := s.publishRoomEvent(ctx, roomID, "room.updated", roomEvent(roomID), ""); err != nil {
		return room, err
	}
	if role == "" {
		if err := s.publishEvent(ctx, []string{memberID}, "room.removed", roomEvent(roomID)); err != nil {
			return room, err
		}
	}
	return room, nil
}

func (s *Service) SetMessageTTL(ctx context.Context, userID, roomID string, seconds int) (models.Room, error) {
	roomUUID, err := uuid.Parse(roomID)
	if err != nil || seconds < 0 || seconds > models.MaxMessageTTLSeconds {
		return models.Room{}, fmt.Errorf("%w: invalid room id or message TTL", ErrInvalidInput)
	}
	roomID = roomUUID.String()
	if err := s.rooms.UpdateTTL(ctx, roomID, userID, seconds); err != nil {
		return models.Room{}, mapRepositoryError(err)
	}
	room, err := s.GetRoom(ctx, userID, roomID)
	if err != nil {
		return models.Room{}, err
	}
	return room, s.publishRoomEvent(ctx, roomID, "room.updated", roomEvent(roomID), "")
}

func roomEvent(roomID string) map[string]string {
	return map[string]string{"room_id": roomID}
}
