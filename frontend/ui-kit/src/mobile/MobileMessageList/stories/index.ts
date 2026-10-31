import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { MobileMessageList } from '../src';
import { MobileMessageBubble } from '../../MobileMessageBubble/src';
const meta = {
    title: 'Chat/Mobile/MessageList',
    component: MobileMessageList,
    args: { items: [{ id: '1', isMine: false, content: createElement(MobileMessageBubble, { isMine: false, content: 'Are we meeting today?', timeLabel: '18:42', createdAt: '2026-10-27T15:42:00Z' }) }, { id: '2', isMine: true, content: createElement(MobileMessageBubble, { isMine: true, isRead: true, content: 'Yes, at 7!', timeLabel: '18:43', createdAt: '2026-10-27T15:43:00Z' }) }], onItemRef: fn() },
    decorators: [Story => createElement('div', { style: { display: 'flex', height: 360, width: '100%' }, children: createElement(Story) })],
} satisfies Meta<typeof MobileMessageList>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { items: [] } };
