import { useLayoutEffect, useEffect, useRef, type RefObject } from 'react';
import type { Message } from '@/entities/message';
import {
    isChatNearBottom,
    isElementVisibleInContainer,
    scrollChatToBottom,
    shouldScrollToNewMessage,
} from './scrollMessages';

export function useMessageListScroll(
    chatId: string,
    messages: Message[],
    firstUnreadId: string | null,
    canInitialScroll: boolean,
    containerRef: RefObject<HTMLDivElement | null>,
    messageRefs: RefObject<Map<string, HTMLDivElement>>,
) {
    const didInitialScrollRef = useRef(false);
    const lastMessageIdRef = useRef<string | null>(null);
    const stickToBottomRef = useRef(true);
    const prevChatIdRef = useRef(chatId);

    if (prevChatIdRef.current !== chatId) {
        prevChatIdRef.current = chatId;
        didInitialScrollRef.current = false;
        lastMessageIdRef.current = null;
        stickToBottomRef.current = true;
    }

    useEffect(() => {
        const container = containerRef.current;
        if (!container) {
            return;
        }

        const onScroll = () => {
            stickToBottomRef.current = isChatNearBottom(container);
        };

        container.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            container.removeEventListener('scroll', onScroll);
        };
    }, [chatId, containerRef]);

    useLayoutEffect(() => {
        const container = containerRef.current;
        if (!container || messages.length === 0) {
            return;
        }

        const lastMessage = messages[messages.length - 1];
        if (!lastMessage) {
            return;
        }

        if (!didInitialScrollRef.current) {
            if (!canInitialScroll) {
                return;
            }

            if (firstUnreadId) {
                const target = messageRefs.current.get(firstUnreadId);
                if (target) {
                    container.scrollTop =
                        target.offsetTop -
                        container.offsetTop -
                        container.clientTop;
                }
            } else {
                scrollChatToBottom(container);
            }

            didInitialScrollRef.current = true;
            lastMessageIdRef.current = lastMessage.id;
            stickToBottomRef.current = isChatNearBottom(container);
            return;
        }

        if (lastMessage.id === lastMessageIdRef.current) {
            return;
        }

        lastMessageIdRef.current = lastMessage.id;

        const lastElement = messageRefs.current.get(lastMessage.id);
        const isVisibleInViewport = lastElement
            ? isElementVisibleInContainer(container, lastElement)
            : false;

        if (
            shouldScrollToNewMessage({
                isMine: lastMessage.isMine,
                wasNearBottom: stickToBottomRef.current,
                isVisibleInViewport,
            })
        ) {
            scrollChatToBottom(container);
            stickToBottomRef.current = true;
        }
    }, [
        canInitialScroll,
        containerRef,
        firstUnreadId,
        messageRefs,
        messages,
    ]);
}
