import type { SettingsLocale } from '../../../contracts/settings';

const ru = {
    title: 'Настройки',
    back: 'К чатам',
    language: 'Язык интерфейса',
    languageHint: 'Изменения применяются сразу и сохраняются на этом устройстве.',
} as const;

const en: Record<keyof typeof ru, string> = {
    title: 'Settings',
    back: 'Back to chats',
    language: 'Interface language',
    languageHint: 'Changes apply immediately and are saved on this device.',
};

export const languageOptions = [
    { value: 'ru', label: 'Русский' },
    { value: 'en', label: 'English' },
] satisfies { value: SettingsLocale; label: string }[];

export function isSettingsLocale(value: string): value is SettingsLocale {
    return value === 'ru' || value === 'en';
}

export function getSettingsMessages(locale: SettingsLocale) {
    return locale === 'en' ? en : ru;
}
