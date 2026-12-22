import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { SettingsMenu } from '../src';
const meta = {
    title: 'Settings/SettingsMenu', component: SettingsMenu,
    args: { items: [
        { id: 'notifications', label: 'Уведомления', icon: 'notifications' },
        { id: 'security', label: 'Конфиденциальность и безопасность', icon: 'security' },
        { id: 'appearance', label: 'Оформление', icon: 'appearance', value: 'Системная' },
        { id: 'language', label: 'Язык интерфейса', icon: 'language', value: 'Русский' },
    ], onSelect: fn() },
    decorators: [(Story) => createElement('div', { style: { maxWidth: 380, padding: 16, background: 'var(--settings-background)' } }, createElement(Story))],
} satisfies Meta<typeof SettingsMenu>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const LongLabels: Story = { args: { items: [{ id: 'language', label: 'Очень длинное название настройки интерфейса приложения', icon: 'language', value: 'Очень длинное название языка' }] } };
