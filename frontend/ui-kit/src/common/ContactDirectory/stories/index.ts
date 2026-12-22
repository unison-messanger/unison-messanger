import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { groups } from '../../../../.storybook/contactFlowFixtures';
import { ContactDirectory } from '../src';
const meta = { title: 'Contacts/ContactDirectory', component: ContactDirectory, args: { groups, onSelect: fn() },
    decorators: [(Story) => createElement('div', { style: { maxWidth: 430, height: 480, display: 'flex', flexDirection: 'column', color: 'var(--foreground)', background: 'var(--settings-surface)' } }, createElement(Story))],
} satisfies Meta<typeof ContactDirectory>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Selected: Story = { args: { selection: true, selectedIds: ['alice'] } };
