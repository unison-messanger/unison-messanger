import { join } from 'path';

export const PROTO_PATHS = {
    AUTH: join(__dirname, '../../../proto/auth.proto'),
    USERS: join(__dirname, '../../../proto/users.proto'),
    LAYOUT: join(__dirname, '../../../proto/layout/v1/layout.proto'),
    MEDIA: join(__dirname, '../../../proto/media/v1/media.proto'),
} as const;
