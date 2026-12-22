import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { groups } from '../../../../.storybook/contactFlowFixtures';
import { SelectedContacts } from '../src';
const meta = { title: 'Contacts/SelectedContacts', component: SelectedContacts, args: { contacts: groups[0].contacts, removeLabel: 'Удалить', onRemove: fn() },
    decorators: [(Story) => createElement('div', { style: { maxWidth: 430, height: 480, display: 'flex', flexDirection: 'column', color: 'var(--foreground)', background: 'var(--settings-surface)' } }, createElement(Story))],
} satisfies Meta<typeof SelectedContacts>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
