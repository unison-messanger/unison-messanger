package presence

import (
	"context"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
)

type Status struct {
	UserID   string     `json:"user_id"`
	Online   bool       `json:"online"`
	LastSeen *time.Time `json:"last_seen,omitempty"`
}

type Store struct {
	redis *redis.Client
}

func NewStore(client *redis.Client) *Store {
	return &Store{redis: client}
}

func (s *Store) TouchOnline(ctx context.Context, userID, sessionID string) (becameOnline bool, err error) {
	key := sessionsKey(userID)
	added, err := s.redis.SAdd(ctx, key, sessionID).Result()
	if err != nil {
		return false, fmt.Errorf("presence sadd: %w", err)
	}
	if added == 0 {
		return false, nil
	}
	count, err := s.redis.SCard(ctx, key).Result()
	if err != nil {
		return false, fmt.Errorf("presence scard: %w", err)
	}
	return count == 1, nil
}

func (s *Store) Leave(ctx context.Context, userID, sessionID string) (becameOffline bool, lastSeen time.Time, err error) {
	key := sessionsKey(userID)
	removed, err := s.redis.SRem(ctx, key, sessionID).Result()
	if err != nil {
		return false, time.Time{}, fmt.Errorf("presence srem: %w", err)
	}
	if removed == 0 {
		return false, time.Time{}, nil
	}
	count, err := s.redis.SCard(ctx, key).Result()
	if err != nil {
		return false, time.Time{}, fmt.Errorf("presence scard: %w", err)
	}
	if count > 0 {
		return false, time.Time{}, nil
	}
	lastSeen = time.Now().UTC()
	if err := s.redis.Set(ctx, lastSeenKey(userID), lastSeen.Format(time.RFC3339Nano), 0).Err(); err != nil {
		return false, time.Time{}, fmt.Errorf("presence set last_seen: %w", err)
	}
	return true, lastSeen, nil
}

func (s *Store) Get(ctx context.Context, userID string) (Status, error) {
	statuses, err := s.GetMany(ctx, []string{userID})
	if err != nil {
		return Status{}, err
	}
	if len(statuses) == 0 {
		return Status{UserID: userID}, nil
	}
	return statuses[0], nil
}

func (s *Store) GetMany(ctx context.Context, userIDs []string) ([]Status, error) {
	if len(userIDs) == 0 {
		return nil, nil
	}

	pipe := s.redis.Pipeline()
	onlineCmds := make([]*redis.IntCmd, len(userIDs))
	lastSeenCmds := make([]*redis.StringCmd, len(userIDs))
	for i, userID := range userIDs {
		onlineCmds[i] = pipe.SCard(ctx, sessionsKey(userID))
		lastSeenCmds[i] = pipe.Get(ctx, lastSeenKey(userID))
	}
	if _, err := pipe.Exec(ctx); err != nil && err != redis.Nil {
		return nil, fmt.Errorf("presence get many: %w", err)
	}

	result := make([]Status, 0, len(userIDs))
	for i, userID := range userIDs {
		count, err := onlineCmds[i].Result()
		if err != nil {
			return nil, fmt.Errorf("presence scard %s: %w", userID, err)
		}
		status := Status{UserID: userID, Online: count > 0}
		if !status.Online {
			raw, err := lastSeenCmds[i].Result()
			if err == nil {
				if parsed, parseErr := time.Parse(time.RFC3339Nano, raw); parseErr == nil {
					status.LastSeen = &parsed
				} else if parsed, parseErr := time.Parse(time.RFC3339, raw); parseErr == nil {
					status.LastSeen = &parsed
				}
			} else if err != redis.Nil {
				return nil, fmt.Errorf("presence last_seen %s: %w", userID, err)
			}
		}
		result = append(result, status)
	}
	return result, nil
}

func sessionsKey(userID string) string {
	return "chat:presence:sessions:" + userID
}

func lastSeenKey(userID string) string {
	return "chat:presence:last_seen:" + userID
}
