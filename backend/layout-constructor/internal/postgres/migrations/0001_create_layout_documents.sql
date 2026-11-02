CREATE TABLE {{schema}}.layout_documents (
    screen TEXT NOT NULL CHECK (screen IN ('auth', 'home')),
    schema_version INTEGER NOT NULL CHECK (schema_version > 0),
    locale TEXT NOT NULL CHECK (locale IN ('ru', 'en')),
    revision TEXT NOT NULL CHECK (revision ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$'),
    -- Only the typed AuthLayout or HomeLayout payload is stored here.
    -- Metadata remains in columns, never duplicated inside the JSON document.
    content JSONB NOT NULL CHECK (jsonb_typeof(content) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (screen, schema_version, locale)
);
