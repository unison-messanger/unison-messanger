-- Compatible with auth-service/prisma/schema.prisma. Existing accounts tables
-- are adopted without changing their rows, defaults, indexes, or constraints.
CREATE TABLE IF NOT EXISTS accounts (
    id TEXT NOT NULL,
    region TEXT NOT NULL,
    phone TEXT NOT NULL,
    is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP(3) NOT NULL,
    CONSTRAINT accounts_pkey PRIMARY KEY (id),
    CONSTRAINT accounts_phone_key UNIQUE (phone)
);
