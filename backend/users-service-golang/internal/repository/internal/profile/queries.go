package profile

const lockUserQuery = `SELECT id FROM users WHERE id = $1 FOR UPDATE`

// SettingsColumns projects the effective settings from a settings row aliased as s.
const SettingsColumns = `
	COALESCE(s.locale_language, 'SYSTEM'), COALESCE(s.theme, 'SYSTEM'), COALESCE(s.chat_theme, 'default'),
	COALESCE(s.phone, 'EVERYBODY')::text, COALESCE(s.last_seen, 'EVERYBODY')::text,
	COALESCE(s.profile_photos, 'EVERYBODY')::text, COALESCE(s.font_size, 'SYSTEM')::text,
	COALESCE(s.personal_colors_profile, 'none'), COALESCE(s.personal_colors_name, 'none')`

const UserColumns = `u.id, COALESCE(u.username, ''), COALESCE(u.display_name, ''), COALESCE(u.bio, ''),
	       u.created_at, u.updated_at,
	       ` + SettingsColumns + `,
	       COALESCE(a.items, '[]'::jsonb)`

const UserJoins = `
	LEFT JOIN settings s ON s.user_id = u.id
	LEFT JOIN LATERAL (
		SELECT jsonb_agg(jsonb_build_object(
			'id', a.id, 'key', COALESCE(a.key, ''), 'url', a.url,
			'created_at', a.created_at AT TIME ZONE 'UTC'
		) ORDER BY a.created_at, a.id) AS items
		FROM avatars a
		WHERE a.user_id = u.id
	) a ON true`

const getUserQuery = `SELECT ` + UserColumns + ` FROM users u ` + UserJoins + ` WHERE u.id = $1`
