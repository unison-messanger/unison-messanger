import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DeviceSessionRow } from '../src';
const meta = { title: 'Settings/DeviceSessionRow', component: DeviceSessionRow,
    args: { device: { id: 'chrome', name: 'Chrome 159', description: 'STREAM · Windows', activity: '3 минуты назад', icon: 'browser' }, onSelect: fn(), terminateLabel: 'Завершить сеанс' },
    decorators: [(Story) => createElement('div', { style: { maxWidth: 380, borderRadius: 26, background: 'var(--settings-surface)', color: 'var(--foreground)' } }, createElement(Story))],
} satisfies Meta<typeof DeviceSessionRow>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Editing: Story = { args: { editing: true } };
export const Pending: Story = { args: { editing: true, disabled: true } };
