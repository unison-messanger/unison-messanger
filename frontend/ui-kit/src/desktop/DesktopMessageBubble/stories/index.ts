import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DesktopMessageBubble } from '../src';
import { MessageAttachment } from '../../../common/MessageAttachment/src';
import { MessageReactions } from '../../../common/MessageReactions/src';
const meta = {
    title: 'Chat/Desktop/MessageBubble',
    component: DesktopMessageBubble,
    args: { isMine: false, content: 'Hi! Are we still meeting at 7?', createdAt: '2026-10-27T15:42:00Z', timeLabel: '18:42' },
    decorators: [Story => createElement('div', { style: { width: '100%', maxWidth: 760 }, children: createElement(Story) })],
} satisfies Meta<typeof DesktopMessageBubble>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Sent: Story = { args: { isMine: true } };
export const Read: Story = { args: { isMine: true, isRead: true } };
export const Reply: Story = { args: { replyTo: { author: 'Anna', content: 'Let’s meet near the station' }, content: 'Sounds good!' } };
export const LongMessage: Story = { args: { content: 'A long message with a URL: https://example.com/a/very/long/path/that/should/wrap/inside/the/bubble\n\nAnd a second paragraph to check multiline text.' } };
export const Attachment: Story = { args: { attachments: createElement(MessageAttachment, { kind: 'file', fileName: 'notes.pdf', secondaryText: '128 KB · Download' }) } };
export const Reactions: Story = { args: { reactions: createElement(MessageReactions, { items: [{ id: 'heart', count: 3, mine: true }], onToggle: fn() }) } };
export const Focused: Story = { args: { focused: true } };
