import { useTranslation } from '@/shared/i18n';

export const contactFlowFallback = {
    "ru": {
        "compose": "Написать сообщение",
        "contactTitle": "Новый контакт",
        "newContact": "Создать контакт",
        "createGroup": "Создать группу",
        "group": "Группа",
        "next": "Далее",
        "create": "Создать",
        "save": "Сохранить контакт",
        "back": "Назад",
        "close": "Закрыть",
        "search": "Поиск",
        "inviteSearch": "Кого бы Вы хотели пригласить?",
        "contactSearch": "Имя, @никнейм или ID",
        "contactHint": "Найдите пользователя STREAM и добавьте его в контакты.",
        "contactsOnly": "Участники выбираются из ваших контактов",
        "groupName": "Название группы",
        "members": "Участники",
        "remove": "Удалить",
        "retry": "Повторить",
        "findContacts": "Добавить контакты",
        "empty": "Контактов пока нет",
        "loading": "Загрузка…",
        "searchEmpty": "Ничего не найдено",
        "searchHint": "Введите не менее 2 символов",
        "contactsChanged": "Список контактов изменился. Выберите участников заново.",
        "createFailed": "Не удалось создать группу. Попробуйте ещё раз.",
        "saveFailed": "Не удалось сохранить контакт",
        "selectContact": "Выберите пользователя и нажмите галочку, чтобы сохранить контакт."
    },
    "en": {
        "compose": "New message",
        "contactTitle": "New contact",
        "newContact": "New contact",
        "createGroup": "New group",
        "group": "Group",
        "next": "Next",
        "create": "Create",
        "save": "Save contact",
        "back": "Back",
        "close": "Close",
        "search": "Search",
        "inviteSearch": "Who would you like to invite?",
        "contactSearch": "Name, @username or ID",
        "contactHint": "Find a STREAM user and save them to your contacts.",
        "contactsOnly": "Choose members from your saved contacts",
        "groupName": "Group name",
        "members": "Members",
        "remove": "Remove",
        "retry": "Try again",
        "findContacts": "Add contacts",
        "empty": "No contacts yet",
        "loading": "Loading…",
        "searchEmpty": "Nothing found",
        "searchHint": "Enter at least 2 characters",
        "contactsChanged": "Your contacts have changed. Please select members again.",
        "createFailed": "Could not create the group. Please try again.",
        "saveFailed": "Could not save contact",
        "selectContact": "Select a user, then tap the checkmark to save the contact."
    }
} as const;
export function useContactFlowLabels() {
    const { t, locale } = useTranslation();
    const fallback = contactFlowFallback[locale.toLowerCase().startsWith('ru') ? 'ru' : 'en'];
    const label = (name: keyof typeof fallback) => {
        const key = `messenger.contactFlow.${name}`;
        const value = t(key);
        return value === key ? fallback[name] : value;
    };
    const labels: Record<keyof typeof fallback, string> = { ...fallback };
    for (const name of Object.keys(fallback) as Array<keyof typeof fallback>) labels[name] = label(name);
    return { labels, label, locale };
}
