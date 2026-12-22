import { createElement, useState } from 'react';
import { fn } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Text } from '../../../common/Text/src';
import { groups, labels, useGroupStory } from '../../../../.storybook/contactFlowFixtures';
import { DesktopGroupCreateView } from '../src';
function Interactive() {
    const [open, setOpen] = useState(true);
    const props = useGroupStory(() => setOpen(false));
    return open ? createElement(DesktopGroupCreateView, props) : createElement('button', { onClick: () => setOpen(true) }, createElement(Text, null, 'Создать группу'));
}
const meta = { title: 'Desktop/Contacts/CreateGroup', component: DesktopGroupCreateView, render: () => createElement(Interactive),
    args: { labels, step: 'members', query: '', name: '', groups, selected: [], count: '0/255', memberLimit: 255, pending: false, loading: false, canContinue: false, onQueryChange: fn(), onNameChange: fn(), onToggle: fn(), onBack: fn(), onClose: fn(), onContinue: fn(), onRetry: fn(), onFindContacts: fn() },
    parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof DesktopGroupCreateView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
