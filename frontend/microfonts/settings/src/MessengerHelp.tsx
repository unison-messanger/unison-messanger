import { Text } from '@unison-messanger/ui-kit';
import type { FC } from 'react';
import styles from './SecuritySettings.module.css';

const guide = {
    ru: {
        title: 'Как пользоваться мессенджером',
        topics: [
            ['Чаты и контакты', 'Найдите человека по имени, никнейму или ID. Откройте личный чат или сохраните контакт. Чтобы создать групповой чат, выберите «Новая группа» и добавьте участников.'],
            ['Профиль и приватность', 'Откройте свой профиль и выберите редактирование. Здесь можно изменить фото и имя, скрыть статус и отключить показ профиля в поиске.'],
            ['Сеансы', 'На главной странице настроек выберите «Выйти». В разделе «Устройства» можно завершить другой сеанс по названию браузера и времени последней активности.'],
            ['История и таймер', 'Откройте поиск в заголовке чата, чтобы найти сообщение или файл на устройстве. Таймер в меню «О чате» применяется к новым сообщениям.'],
            ['Шифрование и устройства', 'Для отправки каждый участник должен войти хотя бы на одном устройстве. Сравните отпечатки ключей с участниками по отдельному каналу связи. После отзыва ключа устройство перестаёт получать ключи новых сообщений.'],
            ['Восстановление доступа', 'При подключении двухфакторной аутентификации сохраните одноразовые коды. Код восстановления и SMS позволяют войти при потере приложения-аутентификатора. История, зашифрованная для старого устройства, требует его ключа.'],
        ],
    },
    en: {
        title: 'How to use the messenger',
        topics: [
            ['Chats and contacts', 'Find people by name, username or ID. Open a direct chat or save a contact. To start a group, choose New group and add participants.'],
            ['Profile and privacy', 'Open your profile and select Edit to change your photo and name, hide your status, or remove your profile from search results.'],
            ['Sessions', 'Choose Log out on the main settings page. In Devices, identify another session by browser and last activity time to sign it out.'],
            ['History and timers', 'Open search in the chat header to find a message or file on your device. The timer in Chat details applies to new messages.'],
            ['Encryption and devices', 'Every participant needs to sign in on at least one device before sending. Compare key fingerprints with participants using a separate channel. Revoking a device key excludes it from new messages.'],
            ['Account recovery', 'Save the one-time recovery codes when you enable two-factor authentication. A recovery code and an SMS let you sign in if you lose your authenticator app. History encrypted for an older device requires its key.'],
        ],
    },
};

export const MessengerHelp: FC<{ locale: string; expanded?: boolean }> = ({ locale, expanded }) => {
    const copy = locale.startsWith('ru') ? guide.ru : guide.en;
    return (
        <details className={styles.section} open={expanded}>
            <summary><Text>{copy.title}</Text></summary>
            <dl>{copy.topics.map(([term, details]) => (
                <div key={term}>
                    <Text as="dt"><Text as="strong">{term}</Text></Text>
                    <Text as="dd">{details}</Text>
                </div>
            ))}</dl>
        </details>
    );
};
