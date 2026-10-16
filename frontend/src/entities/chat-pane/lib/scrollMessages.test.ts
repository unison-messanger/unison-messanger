import { describe, expect, it } from 'vitest';
import {
    isChatNearBottom,
    scrollChatToBottom,
    shouldScrollToNewMessage,
} from './scrollMessages';

describe('isChatNearBottom', () => {
    it('treats the end of the list as near bottom', () => {
        expect(
            isChatNearBottom({ scrollTop: 920, clientHeight: 80, scrollHeight: 1000 }),
        ).toBe(true);
    });

    it('treats a scrolled-up list as away from the bottom', () => {
        expect(
            isChatNearBottom({ scrollTop: 100, clientHeight: 80, scrollHeight: 1000 }),
        ).toBe(false);
    });
});

describe('scrollChatToBottom', () => {
    it('moves scrollTop to scrollHeight', () => {
        const container = { scrollTop: 10, scrollHeight: 400 };
        scrollChatToBottom(container);
        expect(container.scrollTop).toBe(400);
    });
});

describe('shouldScrollToNewMessage', () => {
    it('always follows the sender own message', () => {
        expect(
            shouldScrollToNewMessage({
                isMine: true,
                wasNearBottom: false,
                isVisibleInViewport: false,
            }),
        ).toBe(true);
    });

    it('follows an incoming message that is already on screen', () => {
        expect(
            shouldScrollToNewMessage({
                isMine: false,
                wasNearBottom: false,
                isVisibleInViewport: true,
            }),
        ).toBe(true);
    });

    it('follows an incoming message when the user was watching the bottom', () => {
        expect(
            shouldScrollToNewMessage({
                isMine: false,
                wasNearBottom: true,
                isVisibleInViewport: false,
            }),
        ).toBe(true);
    });

    it('does not jump to an off-screen incoming message', () => {
        expect(
            shouldScrollToNewMessage({
                isMine: false,
                wasNearBottom: false,
                isVisibleInViewport: false,
            }),
        ).toBe(false);
    });
});
