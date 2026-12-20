import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { DesktopChatSidebarHeader, type DesktopChatSidebarHeaderProps } from '../src';

function SearchExample(args: DesktopChatSidebarHeaderProps) {
    const [query, setQuery] = useState(args.searchQuery);
    return createElement(DesktopChatSidebarHeader, { ...args, searchQuery: query, onSearchQueryChange: setQuery });
}
const meta = {
    title: 'Layout/DesktopChatSidebarHeader',
    component: DesktopChatSidebarHeader,
    args: { displayName: 'Alex Morgan', onOpenProfile: () => {}, menuLabel: 'Open profile menu', favoriteMessagesLabel: 'Favorite messages', searchPlaceholder: 'Search chats', searchQuery: '', onSearchQueryChange: () => {} },
    decorators: [(Story) => createElement('div', { style: { width: 360, maxWidth: '100%', background: 'var(--background)' }, children: createElement(Story) })],
} satisfies Meta<typeof DesktopChatSidebarHeader>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Search: Story = { render: (args) => createElement(SearchExample, args) };
export const WithQuery: Story = { args: { searchQuery: 'Alex' }, render: (args) => createElement(SearchExample, args) };
export const LongPlaceholder: Story = { args: { searchPlaceholder: 'Search all conversations and contacts' }, render: (args) => createElement(SearchExample, args) };
export const LongMenuLabels: Story = { args: { displayName: 'Alexandra Morgan Wilson', favoriteMessagesLabel: 'My saved and favorite messages', onOpenFavorites: () => {} }, render: (args) => createElement(SearchExample, args) };
export const WithContacts: Story = { args: { contactsLabel: 'Contacts', onOpenContacts: () => {} }, render: (args) => createElement(SearchExample, args) };
export const WithSettings: Story = { args: { settingsLabel: 'Settings', onOpenSettings: () => {} }, render: (args) => createElement(SearchExample, args) };
