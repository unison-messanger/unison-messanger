export {
    FRIENDS_SEARCH_DEBOUNCE_MS,
    FRIENDS_SEARCH_MIN_LENGTH,
    chatMatchesFriendsSearchQuery,
    excludeKnownChatUsers,
    filterChatsByFriendsSearchQuery,
    isFriendsSearchQueryReady,
    normalizeFriendsSearchQuery,
} from './lib/friendsSearch';
export { useFriendsSearch } from './lib/useFriendsSearch';
export { useOpenDirectChat } from './lib/useOpenDirectChat';
export { useContacts } from './lib/useContacts';
