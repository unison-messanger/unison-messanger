package avatars_repository

const (
	addAvatarQuery = `
		INSERT INTO avatars (id, user_id, key, url, created_at)
		SELECT gen_random_uuid()::text, $1, NULLIF($2, ''), $3,
		       GREATEST(statement_timestamp() AT TIME ZONE 'UTC', MAX(created_at) + INTERVAL '1 millisecond')
		FROM avatars
		WHERE user_id = $1
		HAVING COUNT(*) < $4
	`

	deleteAvatarQuery = `
		WITH removed AS (
			DELETE FROM avatars WHERE user_id = $1 AND id = $2 RETURNING user_id, key
		), queued AS (
			INSERT INTO avatar_media_deletions (user_id, key)
			SELECT user_id, key FROM removed WHERE key <> ''
		)
		SELECT EXISTS (SELECT 1 FROM removed)
	`

	updateAvatarOwnerQuery = `
		UPDATE users
		SET updated_at = GREATEST(updated_at, statement_timestamp() AT TIME ZONE 'UTC', (
			SELECT MAX(created_at) FROM avatars WHERE user_id = $1
		))
		WHERE id = $1
	`
)
