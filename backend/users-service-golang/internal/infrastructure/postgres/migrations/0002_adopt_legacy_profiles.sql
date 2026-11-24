ALTER TABLE avatars ALTER COLUMN key DROP NOT NULL;

DO $migration$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'users'
          AND column_name = 'avatar'
    ) THEN
        RETURN;
    END IF;

    WITH legacy AS (
        SELECT id AS user_id, avatar AS url, updated_at,
               substring(split_part(split_part(avatar, '?', 1), '#', 1)
                         FROM '/(avatars/[^/]+/[^/]+)$') AS file_key
        FROM users
        WHERE avatar IS NOT NULL AND avatar <> ''
    )
    INSERT INTO avatars (id, user_id, key, url, created_at)
    SELECT 'legacy-avatar-' || legacy.user_id,
           legacy.user_id,
           CASE
               WHEN starts_with(legacy.file_key, 'avatars/' || legacy.user_id || '/')
                    AND strpos(legacy.file_key, '..') = 0
                    AND right(legacy.file_key, 2) <> '/.'
                    AND NOT EXISTS (SELECT 1 FROM avatars existing WHERE existing.key = legacy.file_key)
               THEN legacy.file_key
           END,
           legacy.url,
           -- Place the legacy image before existing uploads to preserve the current avatar.
           LEAST(legacy.updated_at, (
               SELECT min(existing.created_at) - interval '1 millisecond'
               FROM avatars existing
               WHERE existing.user_id = legacy.user_id
           ))
    FROM legacy
    WHERE NOT EXISTS (
        SELECT 1
        FROM avatars existing
        WHERE existing.user_id = legacy.user_id
          AND (existing.url = legacy.url OR existing.key = legacy.file_key)
    );

    ALTER TABLE users DROP COLUMN avatar;
END;
$migration$;

INSERT INTO settings (user_id, chat_theme, personal_colors_profile, personal_colors_name)
SELECT id, 'default', 'none', 'none' FROM users
ON CONFLICT (user_id) DO NOTHING;
