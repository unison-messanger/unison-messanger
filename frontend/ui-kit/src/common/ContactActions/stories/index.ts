import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { ContactActions } from '../src';
const meta = { title: 'Contacts/ContactActions', component: ContactActions, args: { groupLabel: 'Создать группу', contactLabel: 'Создать контакт', onCreateGroup: fn(), onNewContact: fn() },
    decorators: [(Story) => createElement('div', { style: { maxWidth: 430, height: 480, display: 'flex', flexDirection: 'column', color: 'var(--foreground)', background: 'var(--settings-surface)' } }, createElement(Story))],
} satisfies Meta<typeof ContactActions>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
