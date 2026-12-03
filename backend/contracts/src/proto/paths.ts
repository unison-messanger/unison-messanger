import { join } from 'path';

export const PROTO_PATHS = {
    AUTH: join(__dirname, '../../../proto/auth.proto'),
    MODERATION: join(__dirname, '../../../proto/moderation/v1/moderation.proto'),
    USERS: join(__dirname, '../../../proto/users.proto'),
    LAYOUT: join(__dirname, '../../../proto/layout/v1/layout.proto'),
} as const;
