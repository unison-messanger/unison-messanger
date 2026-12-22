import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { ContactFlowHeader } from '../src';
const meta = { title: 'Contacts/ContactFlowHeader', component: ContactFlowHeader, args: { title: 'Группа', subtitle: '2/255', backLabel: 'Назад', onBack: fn(), action: { label: 'Далее', onClick: fn() } },
    decorators: [(Story) => createElement('div', { style: { maxWidth: 430, height: 480, display: 'flex', flexDirection: 'column', color: 'var(--foreground)', background: 'var(--settings-surface)' } }, createElement(Story))],
} satisfies Meta<typeof ContactFlowHeader>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
