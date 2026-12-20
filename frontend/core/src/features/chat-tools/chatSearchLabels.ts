const fallback = {
    ru: {
        searchInChat: 'Искать в чате', searchByDate: 'Поиск по дате', showList: 'Показать списком', showChat: 'Показать как чат',
        previous: 'Предыдущее совпадение', next: 'Следующее совпадение', latest: 'К последним сообщениям',
        searching: 'Поиск по истории…', clear: 'Очистить поиск', month: 'Месяц', year: 'Год',
        previousMonth: 'Предыдущий месяц', nextMonth: 'Следующий месяц', done: 'Готово',
        count: 'Сообщений: {count}', position: '{position} из {count}', failed: 'Не удалось загрузить сообщения',
    },
    en: {
        searchInChat: 'Search in chat', searchByDate: 'Search by date', showList: 'Show as list', showChat: 'Show as chat',
        previous: 'Previous match', next: 'Next match', latest: 'Latest messages',
        searching: 'Searching history…', clear: 'Clear search', month: 'Month', year: 'Year',
        previousMonth: 'Previous month', nextMonth: 'Next month', done: 'Done',
        count: 'Messages: {count}', position: '{position} of {count}', failed: 'Could not load messages',
    },
};

export type ChatSearchLabel = keyof typeof fallback.en;

// Older Tanker installations can serve the new controls before their catalog is seeded.
export function chatSearchLabels(t: (key: string) => string, locale: string) {
    const language = locale.toLowerCase().startsWith('ru') ? 'ru' : 'en';
    return (label: ChatSearchLabel) => {
        const key = `messenger.chatSearch.${label}`;
        const value = t(key);
        return value === key ? fallback[language][label] : value;
    };
}
