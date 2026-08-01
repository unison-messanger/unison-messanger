export const CHATS_CHANGED_EVENT = 'unison:chats-changed';

export function notifyChatsChanged() {
    window.dispatchEvent(new Event(CHATS_CHANGED_EVENT));
}
