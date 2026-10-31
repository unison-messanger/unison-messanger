import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn, userEvent, within } from 'storybook/test';
import { DesktopChatPane } from '../src';
import { DesktopChatHeader } from '../../DesktopChatHeader/src';
import { DesktopMessageList } from '../../DesktopMessageList/src';
import { DesktopMessageBubble } from '../../DesktopMessageBubble/src';
import { DesktopMessageComposer } from '../../DesktopMessageComposer/src';
import { DesktopReactionMenu, type DesktopReactionMenuPosition } from '../../DesktopReactionMenu/src';
import { PresenceIndicator } from '../../../common/PresenceIndicator/src';

const labels = { attachFile: 'Attach file', attachPhotoOrVideo: 'Photo or video', removeAttachment: 'Remove attachment', replyTo: 'Reply to', messagePlaceholder: 'Write a message…', send: 'Send' };
const header = createElement(DesktopChatHeader, {
    title: 'Anna Petrova',
    indicator: createElement(PresenceIndicator, { presenceLabel: 'Online', isOnline: true }),
    
});
const composer = createElement(DesktopMessageComposer, { labels, onSend: fn(async () => undefined) });
const items = [
    { id: '1', isMine: false, content: createElement(DesktopMessageBubble, { isMine: false, content: 'Are we meeting today?', timeLabel: '18:42', createdAt: '2026-10-27T15:42:00Z' }) },
    { id: '2', isMine: true, content: createElement(DesktopMessageBubble, { isMine: true, isRead: true, content: 'Yes, at 7!', timeLabel: '18:43', createdAt: '2026-10-27T15:43:00Z' }) },
];

const meta = {
    title: 'Chat/Desktop/ChatPane',
    component: DesktopChatPane,
    args: { header, composer, children: createElement(DesktopMessageList, { items }) },
    decorators: [Story => createElement('div', { style: { height: 420, width: '100%', maxWidth: 760 }, children: createElement(Story) })],
} satisfies Meta<typeof DesktopChatPane>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Loading: Story = { args: { emptyMessage: 'Loading…' } };
export const NotFound: Story = { args: { emptyMessage: 'Conversation not found' } };
export const SendError: Story = { args: { alert: 'Message could not be sent. Please try again.' } };

function FocusedPaneDemo() {
    const [position, setPosition] = useState<DesktopReactionMenuPosition | null>(null);
    const bubble = createElement(DesktopMessageBubble, {
        isMine: false, content: 'A message to focus', timeLabel: '18:42', createdAt: '2026-10-27T15:42:00Z', focused: Boolean(position),
        interactionProps: position ? undefined : {
            onContextMenu: event => {
                event.preventDefault();
                const rect = event.currentTarget.closest('[data-bubble-stack]')?.getBoundingClientRect();
                if (rect) setPosition({ left: rect.left, top: rect.top, width: rect.width, height: rect.height });
            },
        },
    });
    const focusedBubble = position ? createElement(DesktopReactionMenu, {
        position, isMine: false,
        labels: { reactionMenu: 'Add reaction', messageMenu: 'Message actions', reply: 'Reply', copy: 'Copy', reactions: { heart: 'Heart', clown: 'Clown', monkey: 'Monkey', laugh: 'Laugh', cry: 'Cry' } },
        onSelect: () => setPosition(null), onReply: () => setPosition(null), onCopy: () => setPosition(null), onClose: () => setPosition(null),
        children: bubble,
    }) : bubble;
    return createElement(DesktopChatPane, { header, composer, children: createElement(DesktopMessageList, { items: [{ id: 'focus', isMine: false, content: focusedBubble }, items[1]] }) });
}

export const FocusedMessage: Story = {
    render: () => createElement(FocusedPaneDemo),
    play: async ({ canvasElement }) => {
        await userEvent.pointer({ keys: '[MouseRight]', target: within(canvasElement).getByText('A message to focus') });
    },
};
