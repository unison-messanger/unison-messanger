import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { MobileChatHeader } from '../src';
import { PresenceIndicator } from '../../../common/PresenceIndicator/src';
import { TypingIndicator } from '../../../common/TypingIndicator/src';
const meta = {
    title: 'Chat/Mobile/ChatHeader',
    component: MobileChatHeader,
    args: {
        title: 'Anna Petrova', indicator: createElement(PresenceIndicator, { presenceLabel: 'Online', isOnline: true }),
        backLabel: 'Back to chats', onBack: fn(), onOpenDetails: fn(), detailsLabel: 'Chat details',
        onSearchHistory: fn(), searchHistoryLabel: 'Search chat history', searchPlaceholder: 'Search in chat', closeSearchLabel: 'Close',
    },
    render: function Header(args) {
        const [searching, setSearching] = useState(args.isSearching ?? false);
        const [query, setQuery] = useState('');
        return createElement(MobileChatHeader, {
            ...args, isSearching: searching, searchValue: query, onSearchChange: setQuery,
            onSearchHistory: () => { args.onSearchHistory?.(); setSearching(true); },
            onCloseSearch: () => { setSearching(false); setQuery(''); },
        });
    },
    decorators: [Story => createElement('div', { style: { position: 'relative', width: '100%', minHeight: 100 }, children: createElement(Story) })],
} satisfies Meta<typeof MobileChatHeader>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Typing: Story = { args: { indicator: createElement(TypingIndicator, { label: 'typing…', fontSize: 12 }) } };
export const Offline: Story = { args: { indicator: createElement(PresenceIndicator, { presenceLabel: 'Last seen yesterday', isOnline: false }) } };
export const LongTitle: Story = { args: { title: 'A very long conversation title that should remain readable on a narrow screen' } };
export const WithoutPresence: Story = { args: { indicator: null } };
export const SearchOpen: Story = { args: { isSearching: true } };
