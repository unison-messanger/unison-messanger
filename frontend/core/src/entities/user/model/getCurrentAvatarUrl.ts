import type { UserProfile } from './types';

export function getCurrentAvatarUrl(profile: UserProfile | null | undefined): string | undefined {
    const avatars = profile?.avatars;
    return avatars?.[avatars.length - 1]?.url || undefined;
}
