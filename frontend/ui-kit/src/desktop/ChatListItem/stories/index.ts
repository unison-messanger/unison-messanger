import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { DesktopChatListItem } from '../src';

const meta = {
    title: 'Desktop/ChatListItem', component: DesktopChatListItem,
    args: { link: createElement('a', { href: '#chat' }), title: 'Alex Morgan', preview: 'See you tomorrow!',
        dateTime: '2026-10-27T10:24:00Z', time: '10:24', unreadCount: 3 },
    decorators: [(Story) => createElement('div', { style: { width: '100%', maxWidth: 400 }, children: createElement(Story) })],
} satisfies Meta<typeof DesktopChatListItem>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Active: Story = { args: { isActive: true } };
export const Read: Story = { args: { unreadCount: 0 } };
export const LongText: Story = { args: { title: 'Product design and engineering team announcements', preview: 'A long message preview that should truncate with an ellipsis without pushing the badge outside the row.', unreadCount: 1234 } };
