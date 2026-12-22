import type { Translations } from '../../../contracts/tanker';

const copy = {
    ru: {
        title: 'Устройства', back: 'К настройкам', hint: 'Здесь показаны устройства, на которых выполнен вход в STREAM. Вы можете завершить сеанс на любом другом устройстве.',
        current: 'Это устройство', active: 'Активные сеансы', edit: 'Изменить', done: 'Готово', terminate: 'Завершить сеанс',
        terminateOthers: 'Завершить другие сеансы', terminateHint: 'Выйти на всех устройствах, кроме текущего.',
        empty: 'Других активных сеансов нет', loading: 'Загрузка устройств…', retry: 'Повторить', unknownCurrent: 'Не удалось определить текущее устройство.',
        cancel: 'Отмена', confirm: 'Завершить', currentSession: 'Текущий сеанс', unknownBrowser: 'Неизвестный браузер', unknownSystem: 'Неизвестная система',
        unknownTime: 'Время активности неизвестно', windows: 'Компьютер с Windows', linux: 'Компьютер с Linux', device: 'Устройство',
        loadFailed: 'Не удалось загрузить устройства. Попробуйте ещё раз.', actionFailed: 'Не все сеансы удалось завершить. Обновите список или повторите попытку.',
        confirmOne: 'На этом устройстве потребуется снова войти в STREAM. Текущий сеанс продолжит работать.',
        confirmOthers: 'На всех остальных устройствах потребуется снова войти в STREAM. Это устройство останется в системе.',
        created: 'Вход выполнен',
    },
    en: {
        title: 'Devices', back: 'Back to settings', hint: 'These devices are signed in to STREAM. You can end a session on any other device.',
        current: 'This device', active: 'Active sessions', edit: 'Edit', done: 'Done', terminate: 'End session',
        terminateOthers: 'End other sessions', terminateHint: 'Sign out everywhere except this device.',
        empty: 'No other active sessions', loading: 'Loading devices…', retry: 'Try again', unknownCurrent: 'Could not identify the current device.',
        cancel: 'Cancel', confirm: 'End session', currentSession: 'Current session', unknownBrowser: 'Unknown browser', unknownSystem: 'Unknown system',
        unknownTime: 'Last activity is unknown', windows: 'Windows PC', linux: 'Linux computer', device: 'Device',
        loadFailed: 'Could not load devices. Please try again.', actionFailed: 'Some sessions could not be ended. Refresh the list or try again.',
        confirmOne: 'This device will need to sign in to STREAM again. Your current session will remain active.',
        confirmOthers: 'All other devices will need to sign in to STREAM again. This device will remain signed in.',
        created: 'Signed in',
    },
};

export function deviceSessionLabels(locale: string, messages: Translations) {
    const fallback = locale.startsWith('ru') ? copy.ru : copy.en;
    return Object.fromEntries(Object.entries(fallback).map(([key, value]) => [key, messages[`devices.${key}`] || value])) as typeof copy.en;
}
