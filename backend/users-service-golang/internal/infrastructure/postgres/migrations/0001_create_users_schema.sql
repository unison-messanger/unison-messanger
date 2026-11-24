-- Match the Prisma column types and constraint names so existing databases
-- can adopt the Go migrations without rewriting their tables.
DO $enums$
BEGIN
    IF to_regtype(format('%I.privacy_options', current_schema())) IS NULL THEN
        CREATE TYPE privacy_options AS ENUM ('EVERYBODY', 'CONTACTS_ONLY', 'NOBODY');
    END IF;
    IF to_regtype(format('%I.font_size', current_schema())) IS NULL THEN
        CREATE TYPE font_size AS ENUM ('SIZE_XS', 'SIZE_S', 'SIZE_M', 'SIZE_L', 'SIZE_XL', 'SYSTEM');
    END IF;
END;
$enums$;

CREATE TABLE IF NOT EXISTS users (
    id TEXT NOT NULL,
    username TEXT,
    display_name TEXT,
    bio TEXT,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL,
    CONSTRAINT users_pkey PRIMARY KEY (id)
);

CREATE UNIQUE INDEX IF NOT EXISTS users_username_key ON users (username);

CREATE TABLE IF NOT EXISTS avatars (
    id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    key TEXT,
    url TEXT NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT avatars_pkey PRIMARY KEY (id),
    CONSTRAINT avatars_user_id_fkey FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS avatars_key_key ON avatars (key);
CREATE INDEX IF NOT EXISTS avatars_user_id_created_at_idx ON avatars (user_id, created_at);

CREATE TABLE IF NOT EXISTS settings (
    user_id TEXT NOT NULL,
    locale_language TEXT NOT NULL DEFAULT 'SYSTEM',
    theme TEXT NOT NULL DEFAULT 'SYSTEM',
    chat_theme TEXT NOT NULL,
    phone privacy_options NOT NULL DEFAULT 'EVERYBODY',
    last_seen privacy_options NOT NULL DEFAULT 'EVERYBODY',
    profile_photos privacy_options NOT NULL DEFAULT 'EVERYBODY',
    font_size font_size NOT NULL DEFAULT 'SYSTEM',
    personal_colors_profile TEXT NOT NULL,
    personal_colors_name TEXT NOT NULL,
    CONSTRAINT settings_pkey PRIMARY KEY (user_id),
    CONSTRAINT settings_user_id_fkey FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE ON UPDATE CASCADE
);
