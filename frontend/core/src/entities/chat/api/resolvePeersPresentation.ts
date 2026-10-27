import { getUser } from '@/entities/user/api/getUser';
import type { UserProfile } from '@/entities/user/model/types';

function formatUserTitle(user: UserProfile | null, fallbackId: string): string {
    if (!user) return fallbackId;
    return user.displayName || user.username || fallbackId;
}

/** Resolves peer user ids to display titles and the primary peer avatar. */
export async function resolvePeersPresentation(peerIds: string[]): Promise<{
    title: string;
    avatarUrl: string | null;
    username: string | null;
}> {
    if (peerIds.length === 0) {
        return { title: 'Chat', avatarUrl: null, username: null };
    }

    const profiles = await Promise.all(
        peerIds.map((id) => getUser(id).catch(() => null)),
    );

    return {
        title: peerIds
            .map((id, index) => formatUserTitle(profiles[index] ?? null, id))
            .join(', '),
        avatarUrl: profiles[0]?.avatar || null,
        username: profiles[0]?.username || null,
    };
}
