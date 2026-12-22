import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { groups, labels, useGroupStory } from '../../../../.storybook/contactFlowFixtures';
import { DesktopContactsView } from '../src';
import { DesktopGroupCreateView } from '../../DesktopGroupCreateView/src';
function Interactive() {
    const [mode, setMode] = useState<'contacts' | 'newContact'>('contacts');
    const [query, setQuery] = useState('');
    const [selectedId, setSelectedId] = useState<string>();
    const [group, setGroup] = useState(false);
    const [removed, setRemoved] = useState<string[]>([]);
    const wizard = useGroupStory(() => setGroup(false));
    return createElement('div', { style: { height: '100dvh', background: 'var(--settings-background)' } },
        createElement(DesktopContactsView, { labels, mode, query, selectedId, groups: groups.map(item => ({ ...item, contacts: item.contacts.filter(contact => !removed.includes(contact.id) && contact.name.toLowerCase().includes(query.toLowerCase())) })).filter(item => item.contacts.length), pending: false, loading: false,
            onQueryChange: setQuery, onBack: () => { setMode('contacts'); setQuery(''); }, onNewContact: () => { setMode('newContact'); setQuery(''); }, onCreateGroup: () => setGroup(true),
            onSelect: setSelectedId, onRemove: id => setRemoved(current => [...current, id]), onSave: () => { setMode('contacts'); setQuery(''); }, onRetry: fn(),
        }), group ? createElement(DesktopGroupCreateView, wizard) : null);
}
const meta = { title: 'Desktop/Contacts/Contacts', component: DesktopContactsView, render: () => createElement(Interactive), args: { labels, mode: 'contacts', query: '', groups, pending: false, loading: false, onQueryChange: fn(), onBack: fn(), onNewContact: fn(), onCreateGroup: fn(), onSelect: fn(), onRemove: fn(), onSave: fn(), onRetry: fn() }, parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof DesktopContactsView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { render: () => createElement('div', { style: { height: '100dvh' } }, createElement(DesktopContactsView, { labels, mode: 'contacts', query: '', groups: [], pending: false, loading: false, status: labels.empty, onQueryChange: fn(), onBack: fn(), onNewContact: fn(), onCreateGroup: fn(), onSelect: fn(), onRemove: fn(), onSave: fn(), onRetry: fn() })) };
