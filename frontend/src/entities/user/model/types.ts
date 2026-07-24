export interface UserProfile {
    firstName: string;
    lastName: string;
    avatarDataUrl: string | null;
    completedAt: string | null;
}

export const emptyUserProfile: UserProfile = {
    firstName: '',
    lastName: '',
    avatarDataUrl: null,
    completedAt: null,
};
