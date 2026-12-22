export const peerProfileFallback = {
    ru: {
        title: 'Профиль собеседника', close: 'Закрыть профиль', actions: 'Действия с собеседником',
        photos: 'Фотографии профиля', previousPhoto: 'Предыдущая фотография', nextPhoto: 'Следующая фотография',
        photoPosition: 'Фото {position} из {count}', expandPhoto: 'Раскрыть фотографии', collapsePhoto: 'Свернуть фотографии',
        loading: 'Загрузка профиля…', error: 'Не удалось загрузить профиль', retry: 'Повторить',
        message: 'Написать', contact: 'В контакты', savedContact: 'Удалить контакт', search: 'Поиск', more: 'Ещё',
        username: 'Имя пользователя', userId: 'Идентификатор', bio: 'О себе', status: 'Статус',
        copyUsername: 'Скопировать имя пользователя', copyId: 'Скопировать идентификатор', copied: 'Скопировано',
        actionFailed: 'Не удалось выполнить действие. Попробуйте ещё раз.',
        contactsFailed: 'Не удалось проверить контакты', media: 'Медиа', files: 'Файлы', empty: 'Вложений пока нет',
        loadingMedia: 'Загрузка вложений…', mediaFailed: 'Не удалось загрузить вложения', loadMore: 'Загрузить ещё',
        download: 'Скачать', attachmentFailed: 'Не удалось открыть файл',
    },
    en: {
        title: 'Contact profile', close: 'Close profile', actions: 'Contact actions',
        photos: 'Profile photos', previousPhoto: 'Previous photo', nextPhoto: 'Next photo',
        photoPosition: 'Photo {position} of {count}', expandPhoto: 'Expand photos', collapsePhoto: 'Collapse photos',
        loading: 'Loading profile…', error: 'Could not load profile', retry: 'Try again',
        message: 'Message', contact: 'Save', savedContact: 'Remove contact', search: 'Search', more: 'More',
        username: 'Username', userId: 'User ID', bio: 'Bio', status: 'Status',
        copyUsername: 'Copy username', copyId: 'Copy user ID', copied: 'Copied',
        actionFailed: 'Could not complete the action. Please try again.',
        contactsFailed: 'Could not check contacts', media: 'Media', files: 'Files', empty: 'No attachments yet',
        loadingMedia: 'Loading attachments…', mediaFailed: 'Could not load attachments', loadMore: 'Load more',
        download: 'Download', attachmentFailed: 'Could not open file',
    },
};

export function peerProfileLabels(t: (key: string) => string, locale: string) {
    const language = locale.toLowerCase().startsWith('ru') ? 'ru' : 'en';
    return (label: keyof typeof peerProfileFallback.en) => {
        const key = `messenger.peerProfile.${label}`;
        const value = t(key);
        return value === key ? peerProfileFallback[language][label] : value;
    };
}
