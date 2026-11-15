import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DesktopSettingsView, type DesktopSettingsViewProps } from '../src';

function InteractiveSettings(args: DesktopSettingsViewProps) {
    const [locale, setLocale] = useState(args.locale);
    return createElement(DesktopSettingsView, {
        ...args,
        locale,
        onLocaleChange: (value) => { args.onLocaleChange(value); setLocale(value); },
    });
}

const meta = {
    title: 'Desktop/Settings/SettingsView',
    component: DesktopSettingsView,
    args: {
        title: 'Настройки', backLabel: 'К чатам', languageLabel: 'Язык интерфейса',
        languageHint: 'Изменения применяются сразу и сохраняются на этом устройстве.',
        languageOptions: [{ value: 'ru', label: 'Русский' }, { value: 'en', label: 'English' }],
        locale: 'ru', onLocaleChange: fn(), onBack: fn(),
    },
    decorators: [(Story) => createElement('div', {
        style: { width: 760, maxWidth: '100%', height: 600 },
    }, createElement(Story))],
} satisfies Meta<typeof DesktopSettingsView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Russian: Story = {};
export const English: Story = { args: {
    title: 'Settings', backLabel: 'Back to chats', languageLabel: 'Interface language',
    languageHint: 'Changes apply immediately and are saved on this device.', locale: 'en',
} };
export const LongLabels: Story = { args: {
    languageOptions: [{ value: 'ru', label: 'Очень длинное название языка интерфейса приложения' }, { value: 'en', label: 'English' }],
} };
export const Interactive: Story = { render: (args) => createElement(InteractiveSettings, args) };
