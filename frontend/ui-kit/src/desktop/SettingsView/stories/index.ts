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

const profile = {
    displayName: 'Арсений', username: 'arseny', avatars: [], photosLabel: 'Фотографии профиля',
    previousPhotoLabel: 'Предыдущее фото', nextPhotoLabel: 'Следующее фото', photoPositionLabel: 'Фото {position} из {count}',
    editLabel: 'Изменить', changePhotoLabel: 'Изменить фотографию', onOpen: fn(), onEdit: fn(),
};
const groups: DesktopSettingsViewProps['groups'] = [
    [{ id: 'profile', label: 'Мой профиль', icon: 'profile' }],
    [{ id: 'devices', label: 'Устройства', icon: 'devices' }],
    [{ id: 'notifications', label: 'Уведомления', icon: 'notifications' },
        { id: 'security', label: 'Конфиденциальность и безопасность', icon: 'security' },
        { id: 'appearance', label: 'Оформление', icon: 'appearance', value: 'Системная' },
        { id: 'language', label: 'Язык интерфейса', icon: 'language', value: 'Русский' }],
    [{ id: 'help', label: 'Помощь', icon: 'help' }],
];
function SettingsNavigation(args: DesktopSettingsViewProps) {
    const [section, setSection] = useState<string | null>(null);
    const [locale, setLocale] = useState(args.locale);
    return createElement(DesktopSettingsView, { ...args, locale,
        onLocaleChange: setLocale, onSectionChange: setSection, onBack: () => setSection(null),
        activeSection: section ? { id: section, title: groups?.flat().find(item => item.id === section)?.label ?? args.title } : null,
    });
}
export const WithProfile: Story = { args: { profile, groups, logoutLabel: 'Выйти', onLogout: fn(), onSectionChange: fn() }, render: args => createElement(SettingsNavigation, args) };
export const LogoutFailed: Story = { args: { profile, groups, logoutLabel: 'Выйти', onLogout: fn(), logoutError: 'Не удалось выйти. Проверьте подключение и повторите попытку.' } };
export const SavingLanguage: Story = { args: { activeSection: { id: 'language', title: 'Язык интерфейса' }, groups, languageChangePending: true } };
