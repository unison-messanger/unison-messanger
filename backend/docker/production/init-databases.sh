#!/usr/bin/env sh
set -eu

psql -X --dbname=postgres --set=ON_ERROR_STOP=1 <<'SQL'
SELECT format('CREATE DATABASE %I', database_name)
FROM (VALUES
    ('unison_messanger_auth'),
    ('unison_messanger_chats'),
    ('unison_messanger_layout'),
    ('unison_messanger_tanker'),
    ('unison_messanger_users')
) AS required(database_name)
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = required.database_name)
\gexec
SQL
