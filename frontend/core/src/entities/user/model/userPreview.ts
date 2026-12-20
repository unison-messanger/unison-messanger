export interface UserPreview {
    id: string;
    name: string;
    avatarUrl: string | null;
}

const previewCache = new Map<string, UserPreview>();
const inflight = new Map<string, Promise<UserPreview>>();

export function clearUserPreviews(): void {
    inflight.clear();
    previewCache.clear();
}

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
                avatarUrl: profile.avatar || null,
            };
            return preview;
        })
        .catch(() => {
            const fallback: UserPreview = {
                id: userId,
                name: userId,
                avatarUrl: null,
            };
            return fallback;
        })
        .then(preview => {
            // A request from a previous session must not populate the new user's cache.
            if (inflight.get(userId) === request) {
                inflight.delete(userId);
                previewCache.set(userId, preview);
            }
            return preview;
        });

    inflight.set(userId, request);
    return request;
}
