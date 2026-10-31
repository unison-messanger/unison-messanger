import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MobileChatSidebarHeader, type MobileChatSidebarHeaderProps } from '../src';

function SearchExample(args: MobileChatSidebarHeaderProps) {
    const [query, setQuery] = useState(args.searchQuery);
    return createElement(MobileChatSidebarHeader, { ...args, searchQuery: query, onSearchQueryChange: setQuery });
}
const meta = {
    title: 'Layout/MobileChatSidebarHeader',
    component: MobileChatSidebarHeader,
    args: { searchPlaceholder: 'Search chats', searchQuery: '', onSearchQueryChange: () => {} },
    decorators: [(Story) => createElement('div', { style: { width: 360, maxWidth: '100%', background: 'var(--background)' }, children: createElement(Story) })],
} satisfies Meta<typeof MobileChatSidebarHeader>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Search: Story = { render: (args) => createElement(SearchExample, args) };
export const WithQuery: Story = { args: { searchQuery: 'Alex' }, render: (args) => createElement(SearchExample, args) };
export const LongPlaceholder: Story = { args: { searchPlaceholder: 'Search all conversations and contacts' }, render: (args) => createElement(SearchExample, args) };
