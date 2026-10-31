import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MobileChatList } from '../src';
import { MobileChatListItem } from '../../ChatListItem/src';

const makeRow = (title: string, unreadCount = 0) => createElement(MobileChatListItem, {
    link: createElement('a', { href: '#chat' }), title, preview: 'An example conversation',
    time: '10:24', dateTime: '2026-10-27T10:24:00Z', unreadCount,
});
const meta = {
    title: 'Mobile/ChatList', component: MobileChatList,
    args: { items: [{ key: '1', content: makeRow('Design team', 3) }, { key: '2', content: makeRow('Alex Morgan') }] },
    decorators: [(Story) => createElement('div', { style: { display: 'flex', height: 360, maxWidth: 440 }, children: createElement(Story) })],
} satisfies Meta<typeof MobileChatList>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { items: [] } };
