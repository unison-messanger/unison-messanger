import type { SettingsPageProps } from '../../../contracts/settings';

const labels = {
    ru: {
        profile: 'Мой профиль', edit: 'Изменить', changePhoto: 'Изменить фотографию',
        photos: 'Фотографии профиля', previousPhoto: 'Предыдущая фотография', nextPhoto: 'Следующая фотография',
        photoPosition: 'Фото {position} из {count}', devices: 'Устройства', security: 'Конфиденциальность и безопасность',
        appearance: 'Оформление', help: 'Помощь', logout: 'Выйти', loggingOut: 'Выход…',
        logoutFailed: 'Не удалось выйти. Проверьте подключение и повторите попытку.',
        theme: 'Цветовая тема', system: 'Системная', light: 'Светлая', dark: 'Тёмная',
        themeHint: 'Системная тема следует настройкам вашего устройства.',
        themeFailed: 'Не удалось сохранить тему. Попробуйте ещё раз.',
    },
    en: {
        profile: 'My profile', edit: 'Edit', changePhoto: 'Change photo',
        photos: 'Profile photos', previousPhoto: 'Previous photo', nextPhoto: 'Next photo',
        photoPosition: 'Photo {position} of {count}', devices: 'Devices', security: 'Privacy and security',
        appearance: 'Appearance', help: 'Help', logout: 'Log out', loggingOut: 'Logging out…',
        logoutFailed: 'Could not log out. Check your connection and try again.',
        theme: 'Color theme', system: 'System', light: 'Light', dark: 'Dark',
        themeHint: 'The system theme follows your device’s appearance.',
        themeFailed: 'Could not save the theme. Please try again.',
    },
};

export function settingsLabels({ locale, messages }: Pick<SettingsPageProps, 'locale' | 'messages'>) {
    const fallback = locale.startsWith('ru') ? labels.ru : labels.en;
    return Object.fromEntries(Object.entries(fallback).map(([key, value]) => [key, messages[key] || value])) as typeof labels.en;
}
