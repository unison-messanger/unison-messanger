import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ContactActionIcon } from '../src';
const meta = { title: 'Contacts/ContactActionIcon', component: ContactActionIcon, args: { kind: 'group' },
    decorators: [(Story) => createElement('div', { style: { maxWidth: 430, height: 480, display: 'flex', flexDirection: 'column', color: 'var(--foreground)', background: 'var(--settings-surface)' } }, createElement(Story))],
} satisfies Meta<typeof ContactActionIcon>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
