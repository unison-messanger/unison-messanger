import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { FriendsSearchResultItem } from '@unison-messanger/ui-kit';
import {
    MobileFriendsSearchView,
    type MobileFriendsSearchViewProps,
} from '../src/mobile/components/friends-search/FriendsSearchView';
const sections = [{ id: 'chats', title: 'Chats', items: [{ id: 'anna', content: createElement(FriendsSearchResultItem, {
    name: 'Anna Lee', username: 'annalee', actionLabel: 'Open chat', openingLabel: 'Starting…', onSelect: fn(),
}) }] }, { id: 'global', title: 'Global search', items: [{ id: 'alex', content: createElement(FriendsSearchResultItem, {
    name: 'Alex Smith', username: 'alexsmith', actionLabel: 'Start chat', openingLabel: 'Starting…', onSelect: fn(),
}) }] }];
const meta = {
    title: 'Mobile/Search/FriendsSearchView', component: MobileFriendsSearchView,
    args: {
        title: 'Find friends', hint: 'Search your chats and discover people by username.',
        placeholder: 'Search people', query: '', onQueryChange: fn(), sections: [], backLabel: 'Back to chats', onBack: fn(),
    },
    decorators: [(Story) => createElement('div', { style: { width: 360, maxWidth: '100%', height: 500 } }, createElement(Story))],
} satisfies Meta<typeof MobileFriendsSearchView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Initial: Story = {};
export const Results: Story = { args: { query: 'ann', sections } };
export const Loading: Story = { args: { query: 'ann', status: 'Searching…' } };
export const TooShort: Story = { args: { query: 'a', status: 'Enter at least three characters.' } };
export const Empty: Story = { args: { query: 'nobody', status: 'Nothing found' } };
export const Error: Story = { args: { query: 'ann', error: 'Could not load results. Try again.' } };
function InteractiveSearch(args: MobileFriendsSearchViewProps) {
    const [query, setQuery] = useState(args.query);
    return createElement(MobileFriendsSearchView, { ...args, query,
        sections: query.length >= 3 ? sections : [],
        status: query.length > 0 && query.length < 3 ? 'Enter at least three characters.' : null,
        onQueryChange: (value) => { args.onQueryChange(value); setQuery(value); },
    });
}
export const Interactive: Story = { render: (args) => createElement(InteractiveSearch, args) };
