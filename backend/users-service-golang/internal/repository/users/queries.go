package users_repository

import "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/internal/profile"

const (
	createUserQuery = `
		WITH created AS (
			INSERT INTO users (id, username, display_name, bio, created_at, updated_at)
			VALUES ($1, NULLIF($2, ''), NULLIF($3, ''), NULLIF($4, ''),
			        statement_timestamp() AT TIME ZONE 'UTC', statement_timestamp() AT TIME ZONE 'UTC')
			RETURNING id
		)
		INSERT INTO settings (user_id, chat_theme, personal_colors_profile, personal_colors_name)
		SELECT id, 'default', 'none', 'none' FROM created
	`

	updateUserQuery = `
		UPDATE users
		SET username = CASE WHEN $2::text IS NULL THEN username ELSE NULLIF($2, '') END,
		    display_name = CASE WHEN $3::text IS NULL THEN display_name ELSE NULLIF($3, '') END,
		    bio = CASE WHEN $4::text IS NULL THEN bio ELSE NULLIF($4, '') END,
		    updated_at = GREATEST(updated_at, statement_timestamp() AT TIME ZONE 'UTC')
		WHERE id = $1
	`

	deleteUserQuery = `DELETE FROM users WHERE id = $1`

	enqueueAvatarDeletionsQuery = `
		INSERT INTO avatar_media_deletions (user_id, key)
		SELECT user_id, key FROM avatars WHERE user_id = $1 AND key <> ''
	`

	searchUsersQuery = `
		SELECT ` + profile.UserColumns + `
		FROM (
			SELECT id, username, display_name, bio, created_at, updated_at
			FROM users
			WHERE id <> $2 AND username IS NOT NULL
			  AND (strpos(lower(username), lower($1)) > 0 OR strpos(lower(display_name), lower($1)) > 0)
			ORDER BY username, id
			LIMIT $3
		) u ` + profile.UserJoins + `
		ORDER BY u.username, u.id
	`
)
