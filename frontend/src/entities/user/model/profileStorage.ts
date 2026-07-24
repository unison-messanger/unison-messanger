import { emptyUserProfile, type UserProfile } from './types';

const PROFILE_KEY_PREFIX = 'unison.user.profile:';

const listeners = new Set<() => void>();

function storageKey(userId: string): string {
    return `${PROFILE_KEY_PREFIX}${userId}`;
}

function emit() {
    listeners.forEach((listener) => listener());
}

export function subscribeUserProfiles(listener: () => void) {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

export function getUserProfile(userId: string): UserProfile {
    if (typeof window === 'undefined') {
        return emptyUserProfile;
    }

    try {
        const raw = localStorage.getItem(storageKey(userId));

        if (!raw) {
            return emptyUserProfile;
        }

        const parsed = JSON.parse(raw) as Partial<UserProfile>;

        return {
            firstName: typeof parsed.firstName === 'string' ? parsed.firstName : '',
            lastName: typeof parsed.lastName === 'string' ? parsed.lastName : '',
            avatarDataUrl:
                typeof parsed.avatarDataUrl === 'string' ? parsed.avatarDataUrl : null,
            completedAt: typeof parsed.completedAt === 'string' ? parsed.completedAt : null,
        };
    } catch {
        return emptyUserProfile;
    }
}

export function saveUserProfile(userId: string, profile: UserProfile): void {
    localStorage.setItem(storageKey(userId), JSON.stringify(profile));
    emit();
}

export function clearUserProfile(userId: string): void {
    localStorage.removeItem(storageKey(userId));
    emit();
}

export function isOnboardingCompleted(userId: string): boolean {
    const profile = getUserProfile(userId);

    return Boolean(
        profile.completedAt &&
            profile.firstName.trim() &&
            profile.lastName.trim() &&
            profile.avatarDataUrl,
    );
}
