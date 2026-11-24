package mediadeletions

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Queue struct {
	pool *pgxpool.Pool
}

func New(pool *pgxpool.Pool) *Queue {
	return &Queue{pool: pool}
}

// ProcessMediaDeletion attempts one due deletion. The row stays locked until
// successful deletion or rescheduling, so other workers can process other rows.
func (r *Queue) ProcessMediaDeletion(ctx context.Context, deleteFile func(context.Context, string, string) error) (bool, error) {
	var processed bool
	var mediaErr error
	err := pgx.BeginFunc(ctx, r.pool, func(tx pgx.Tx) error {
		var id int64
		var userID, key string
		err := tx.QueryRow(ctx, `SELECT id, user_id, key FROM avatar_media_deletions
			WHERE available_at <= statement_timestamp()
			ORDER BY available_at, id LIMIT 1 FOR UPDATE SKIP LOCKED`).Scan(&id, &userID, &key)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		processed = true
		if err := deleteFile(ctx, userID, key); err != nil {
			mediaErr = fmt.Errorf("remove avatar object %q: %w", key, err)
			_, err = tx.Exec(ctx, `UPDATE avatar_media_deletions
				SET available_at = statement_timestamp() + INTERVAL '5 seconds' WHERE id = $1`, id)
			return err
		}
		_, err = tx.Exec(ctx, `DELETE FROM avatar_media_deletions WHERE id = $1`, id)
		return err
	})
	if err != nil {
		return false, fmt.Errorf("process avatar media deletion: %w", errors.Join(err, mediaErr))
	}
	return processed, mediaErr
}
