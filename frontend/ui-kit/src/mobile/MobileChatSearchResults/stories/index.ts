import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { MobileChatSearchResults } from '../src';

const meta = {
    title: 'Chat/Mobile/SearchResults',
    component: MobileChatSearchResults,
    args: {
        label: 'Search chat history',
        items: [
            { id: 'one', text: 'Let’s meet after lunch.', date: 'Today, 12:30', dateTime: '2026-12-20T12:30:00Z' },
            { id: 'two', text: 'Meeting notes.pdf', date: 'Yesterday, 18:15', dateTime: '2026-12-19T18:15:00Z' },
        ],
        loadingLabel: 'Loading…',
        emptyLabel: 'Nothing found',
        loadMoreLabel: 'Search older messages',
        onLoadMore: fn(),
    },
    decorators: [Story => createElement('div', {
        style: { position: 'relative', height: 420 }, children: createElement(Story),
    })],
} satisfies Meta<typeof MobileChatSearchResults>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Loading: Story = { args: { items: [], loading: true } };
export const Empty: Story = { args: { items: [], onLoadMore: undefined } };
export const Failed: Story = { args: { items: [], error: 'Could not load chat history', loadMoreLabel: 'Retry' } };
