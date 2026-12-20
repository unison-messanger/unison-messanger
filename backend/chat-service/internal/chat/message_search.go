package chat

import (
	"context"
	"fmt"
	"time"

	"github.com/crucified999/chat-service/internal/models"
	"github.com/google/uuid"
)

func (s *Service) MessageSearchStats(ctx context.Context, userID, roomID string) (models.MessageSearchStats, error) {
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return models.MessageSearchStats{}, err
	}
	return s.messages.SearchStats(ctx, roomID, userID)
}

func (s *Service) MessageContext(ctx context.Context, userID, roomID, messageID, date string) (models.MessageContext, error) {
	if err := s.requireMember(ctx, roomID, userID); err != nil {
		return models.MessageContext{}, err
	}
	if (messageID == "") == (date == "") || (messageID != "" && uuid.Validate(messageID) != nil) {
		return models.MessageContext{}, fmt.Errorf("%w: provide one message_id or at timestamp", ErrInvalidInput)
	}
	var at *time.Time
	if date != "" {
		value, err := time.Parse(time.RFC3339Nano, date)
		if err != nil {
			return models.MessageContext{}, fmt.Errorf("%w: invalid timestamp", ErrInvalidInput)
		}
		at = &value
	}
	result, err := s.messages.Context(ctx, roomID, userID, messageID, at)
	if err != nil {
		return result, mapRepositoryError(err)
	}
	for i := range result.Items {
		s.enrichMessage(&result.Items[i])
	}
	return result, nil
}
