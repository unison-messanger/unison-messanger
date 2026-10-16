export const CHAT_NEAR_BOTTOM_PX = 80;

export function isChatNearBottom(
    container: Pick<HTMLElement, 'scrollTop' | 'clientHeight' | 'scrollHeight'>,
    thresholdPx = CHAT_NEAR_BOTTOM_PX,
): boolean {
    return (
        container.scrollTop + container.clientHeight >=
        container.scrollHeight - thresholdPx
    );
}

export function scrollChatToBottom(container: {
    scrollTop: number;
    scrollHeight: number;
}): void {
    container.scrollTop = container.scrollHeight;
}

export function isElementVisibleInContainer(
    container: HTMLElement,
    element: HTMLElement,
): boolean {
    const root = container.getBoundingClientRect();
    const rect = element.getBoundingClientRect();

    return rect.bottom > root.top && rect.top < root.bottom;
}

export function shouldScrollToNewMessage(options: {
    isMine: boolean;
    wasNearBottom: boolean;
    isVisibleInViewport: boolean;
}): boolean {
    if (options.isMine) {
        return true;
    }

    return options.wasNearBottom || options.isVisibleInViewport;
}
