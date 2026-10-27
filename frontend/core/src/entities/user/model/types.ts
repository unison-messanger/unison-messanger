export interface UserAvatar {
    id: string;
    url: string;
    createdAt: string;
}

export interface UserProfile {
    id: string;
    username: string;
    displayName: string;
    avatar: string;
    bio: string;
    createdAt: string;
    updatedAt: string;
    avatars: UserAvatar[];
}
