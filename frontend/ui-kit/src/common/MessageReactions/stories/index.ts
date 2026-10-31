import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { MessageReactions } from '../src';

const meta = {
    title: 'Chat/MessageReactions',
    component: MessageReactions,
    args: { items: [{ id: 'heart', count: 2, avatars: [{ id: '1', name: 'Anna' }, { id: '2', name: 'Max' }] }], onToggle: fn() },
    decorators: [Story => createElement('div', { style: { width: '100%', maxWidth: 760 }, children: createElement(Story) })],
} satisfies Meta<typeof MessageReactions>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Mine: Story = { args: { items: [{ id: 'heart', count: 1, mine: true, avatars: [{ id: '1', name: 'Anna' }] }] } };
export const Many: Story = { args: { items: [{ id: 'heart', count: 42 }, { id: 'laugh', count: 18, mine: true }, { id: 'monkey', count: 5 }] } };
export const Fresh: Story = { args: { items: [{ id: 'clown', count: 1, fresh: true, avatars: [{ id: '1', name: 'Anna', fresh: true }] }] } };
export const Empty: Story = { args: { items: [] } };
