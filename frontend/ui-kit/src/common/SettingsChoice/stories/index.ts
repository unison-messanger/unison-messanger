import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { SettingsChoice, type SettingsChoiceProps } from '../src';
function InteractiveChoice(args: SettingsChoiceProps) {
    const [value, setValue] = useState(args.value);
    return createElement(SettingsChoice, { ...args, value, onChange: next => { setValue(next); args.onChange(next); } });
}
const meta = {
    title: 'Settings/SettingsChoice', component: SettingsChoice,
    args: { label: 'Цветовая тема', hint: 'Системная тема следует настройкам вашего устройства.', options: [{ value: 'system', label: 'Системная' }, { value: 'light', label: 'Светлая' }, { value: 'dark', label: 'Тёмная' }], value: 'system', onChange: fn() },
    decorators: [(Story) => createElement('div', { style: { maxWidth: 380, padding: 16, background: 'var(--settings-background)' } }, createElement(Story))],
} satisfies Meta<typeof SettingsChoice>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { render: args => createElement(InteractiveChoice, args) };
export const Pending: Story = { args: { pending: true } };
export const Failed: Story = { args: { error: 'Не удалось сохранить настройки. Попробуйте ещё раз.' } };
