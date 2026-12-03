import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { FriendsSearchResultItem } from '../src';

const meta = {
    title: 'Search/FriendsSearchResultItem',
    component: FriendsSearchResultItem,
    args: {
        name: 'Anna Lee',
        username: 'annalee',
        actionLabel: 'Open chat',
        openingLabel: 'Starting…',
        onSelect: fn(),
    },
    decorators: [(Story) => createElement('div', { style: { width: 420, maxWidth: '100%' } }, createElement(Story))],
} satisfies Meta<typeof FriendsSearchResultItem>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const WithoutUsername: Story = { args: { username: null } };
export const NewChat: Story = { args: { actionLabel: 'Start chat' } };
export const Opening: Story = { args: { isOpening: true, disabled: true } };
export const Disabled: Story = { args: { disabled: true } };
export const LongText: Story = { args: { name: 'Alexandra Alexandra Alexandra Alexandra Alexandra', username: 'very_long_username_very_long_username' } };
export const WithContactAction: Story = {
    args: { contactAction: { label: 'Save contact', onSelect: fn() } },
};
