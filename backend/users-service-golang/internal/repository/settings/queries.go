package settings_repository

import "github.com/unison-messanger/unison-messanger/backend/users-service-golang/internal/repository/internal/profile"

const (
	getSettingsQuery = `
		SELECT ` + profile.SettingsColumns + `
		FROM users u
		LEFT JOIN settings s ON s.user_id = u.id
		WHERE u.id = $1
	`

	upsertSettingsQuery = `
		INSERT INTO settings AS s (
			user_id, locale_language, theme, chat_theme, phone, last_seen, profile_photos,
			font_size, personal_colors_profile, personal_colors_name
		)
		SELECT id, COALESCE($2::text, 'SYSTEM'), COALESCE($3::text, 'SYSTEM'), COALESCE($4::text, 'default'),
		       COALESCE($5::text, 'EVERYBODY')::privacy_options, COALESCE($6::text, 'EVERYBODY')::privacy_options,
		       COALESCE($7::text, 'EVERYBODY')::privacy_options, COALESCE($8::text, 'SYSTEM')::font_size,
		       COALESCE($9::text, 'none'), COALESCE($10::text, 'none')
		FROM users
		WHERE id = $1
		FOR KEY SHARE
		ON CONFLICT (user_id) DO UPDATE SET
			locale_language = COALESCE($2::text, s.locale_language),
			theme = COALESCE($3::text, s.theme),
			chat_theme = COALESCE($4::text, s.chat_theme),
			phone = COALESCE($5::text::privacy_options, s.phone),
			last_seen = COALESCE($6::text::privacy_options, s.last_seen),
			profile_photos = COALESCE($7::text::privacy_options, s.profile_photos),
			font_size = COALESCE($8::text::font_size, s.font_size),
			personal_colors_profile = COALESCE($9::text, s.personal_colors_profile),
			personal_colors_name = COALESCE($10::text, s.personal_colors_name)
		RETURNING ` + profile.SettingsColumns + `
	`
)
