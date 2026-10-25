import { join } from 'path';

export const PROTO_PATHS = {
    AUTH: join(__dirname, '../../../proto/auth.proto'),
    USERS: join(__dirname, '../../../proto/users.proto'),
} as const;
