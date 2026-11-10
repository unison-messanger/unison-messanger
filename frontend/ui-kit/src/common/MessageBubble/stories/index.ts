import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { MessageBubble } from '../src';
import { MessageAttachment } from '../../MessageAttachment/src';
import { MessageReactions } from '../../MessageReactions/src';
const meta = {
    title: 'Chat/Common/MessageBubble',
    component: MessageBubble,
    args: { isMine: false, content: 'Hi! Are we still meeting at 7?', createdAt: '2026-10-27T15:42:00Z', timeLabel: '18:42' },
    decorators: [Story => createElement('div', { style: { width: '100%', maxWidth: 760 }, children: createElement(Story) })],
} satisfies Meta<typeof MessageBubble>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Sent: Story = { args: { isMine: true } };
export const Read: Story = { args: { isMine: true, isRead: true } };
export const InlineTime: Story = { args: { isMine: true, isRead: true, content: 'или завтра он не попросит?', timeLabel: '14:53' } };
export const ShortMessage: Story = { args: { content: 'другие парки', timeLabel: '10:36' } };
export const WithoutTail: Story = { args: { hasTail: false } };
export const MessageGroup: Story = {
    render: args => createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
        ...['например другая учёба', 'другие парки', 'праки', 'все не успеваешь'].map((content, index, messages) => createElement(MessageBubble, {
            ...args,
            key: content,
            content,
            hasTail: index === messages.length - 1,
        })),
    ),
};
export const SentMessageGroup: Story = { ...MessageGroup, args: { isMine: true, isRead: true } };
export const Reply: Story = { args: { replyTo: { author: 'Anna', content: 'Let’s meet near the station' }, content: 'Sounds good!' } };
export const LongMessage: Story = { args: { content: 'A long message with a URL: https://example.com/a/very/long/path/that/should/wrap/inside/the/bubble\n\nAnd a second paragraph to check multiline text.' } };
export const NarrowMultiline: Story = {
    args: { isMine: true, isRead: true, content: 'Длинное сообщение переносится на несколько строк, а время остаётся в конце последней.' },
    decorators: [Story => createElement('div', { style: { width: 320 }, children: createElement(Story) })],
};
export const Attachment: Story = { args: { attachments: createElement(MessageAttachment, { kind: 'file', fileName: 'notes.pdf', secondaryText: '128 KB · Download' }) } };
export const MediaOnly: Story = { args: { content: undefined, hasMedia: true, attachments: createElement(MessageAttachment, { kind: 'image', fileName: 'photo.jpg' }) } };
export const Reactions: Story = { args: { reactions: createElement(MessageReactions, { items: [{ id: 'heart', count: 3, mine: true }], onToggle: fn() }) } };
export const Focused: Story = { args: { focused: true } };
