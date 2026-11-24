import { getCurrentAvatarUrl } from './getCurrentAvatarUrl';

export interface UserPreview {
    id: string;
    name: string;
    avatarUrl: string | null;
}

const previewCache = new Map<string, UserPreview>();
const inflight = new Map<string, Promise<UserPreview>>();

export function seedUserPreviews(previews: UserPreview[]): void {
    for (const preview of previews) {
        previewCache.set(preview.id, preview);
    }
}

export function getCachedUserPreview(userId: string): UserPreview | undefined {
    return previewCache.get(userId);
}

export async function resolveUserPreview(userId: string): Promise<UserPreview> {
    const cached = previewCache.get(userId);
    if (cached) {
        return cached;
    }

    const pending = inflight.get(userId);
    if (pending) {
        return pending;
    }

    const request = import('../api/getUser')
        .then(({ getUser }) => getUser(userId))
        .then((profile) => {
            const preview: UserPreview = {
                id: profile.id,
                name: profile.displayName || profile.username || userId,
                avatarUrl: getCurrentAvatarUrl(profile) ?? null,
            };
            previewCache.set(userId, preview);
            return preview;
        })
        .catch(() => {
            const fallback: UserPreview = {
                id: userId,
                name: userId,
                avatarUrl: null,
            };
            previewCache.set(userId, fallback);
            return fallback;
        })
        .finally(() => {
            inflight.delete(userId);
        });

    inflight.set(userId, request);
    return request;
}
