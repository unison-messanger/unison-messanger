import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { ContactSearch } from '../src';
const meta = { title: 'Contacts/ContactSearch', component: ContactSearch, args: { value: '', placeholder: 'Кого бы Вы хотели пригласить?', onChange: fn() },
    decorators: [(Story) => createElement('div', { style: { maxWidth: 430, height: 480, display: 'flex', flexDirection: 'column', color: 'var(--foreground)', background: 'var(--settings-surface)' } }, createElement(Story))],
} satisfies Meta<typeof ContactSearch>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
