package chat

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/unison-messanger/unison-messanger/backend/common-go/logger"
)

// Expiration is enforced in read queries. This worker removes stored content and
// attachments asynchronously and can run on every replica.
func (s *Service) RunExpirationCleanup(ctx context.Context, log logger.Logger) {
	ticker := time.NewTicker(15 * time.Second)
	defer ticker.Stop()
	for ctx.Err() == nil {
		cleanupCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
		if err := s.cleanupExpired(cleanupCtx); err != nil && ctx.Err() == nil {
			log.Error("chat expiration cleanup failed", "err", err)
		}
		cancel()
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (s *Service) cleanupExpired(ctx context.Context) error {
	if err := s.messages.ExpireMessages(ctx); err != nil {
		return err
	}
	if !s.media.Enabled() {
		return nil
	}
	for range 20 {
		key, ownerID, err := s.messages.ClaimExpiredMedia(ctx)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		if err := s.media.Delete(ctx, ownerID, key); err != nil {
			return err
		}
		if err := s.messages.FinishExpiredMedia(ctx, key); err != nil {
			return err
		}
	}
	return nil
}
