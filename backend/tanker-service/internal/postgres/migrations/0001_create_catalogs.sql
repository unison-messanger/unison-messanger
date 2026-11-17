CREATE TABLE tanker.locales (
    code TEXT PRIMARY KEY CHECK (code ~ '^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$'),
    label TEXT NOT NULL CHECK (btrim(label) <> ''),
    is_default BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE UNIQUE INDEX locales_single_default ON tanker.locales (is_default) WHERE is_default;

CREATE TABLE tanker.namespaces (
    name TEXT PRIMARY KEY CHECK (name ~ '^[A-Za-z0-9]+([-_][A-Za-z0-9]+)*$')
);

CREATE TABLE tanker.translations (
    namespace TEXT NOT NULL REFERENCES tanker.namespaces (name),
    locale TEXT NOT NULL REFERENCES tanker.locales (code),
    key TEXT NOT NULL CHECK (btrim(key) <> ''),
    value TEXT NOT NULL,
    PRIMARY KEY (namespace, locale, key)
);
