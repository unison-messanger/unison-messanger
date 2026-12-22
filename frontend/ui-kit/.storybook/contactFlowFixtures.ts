import { useState } from 'react';
import type { ContactFlowLabels, ContactGroup, GroupCreateViewProps } from '../src/common/lib/contactFlows';
export const labels: ContactFlowLabels = {compose: 'Написать сообщение', contactTitle: 'Новый контакт', newContact: 'Создать контакт', createGroup: 'Создать группу', group: 'Группа', next: 'Далее', create: 'Создать', save: 'Сохранить контакт', back: 'Назад', close: 'Закрыть', search: 'Поиск', inviteSearch: 'Кого бы Вы хотели пригласить?', contactSearch: 'Имя, @никнейм или ID', contactHint: 'Найдите пользователя STREAM и добавьте его в контакты.', contactsOnly: 'Участники выбираются из ваших контактов', groupName: 'Название группы', members: 'Участники', remove: 'Удалить', retry: 'Повторить', findContacts: 'Добавить контакты', empty: 'Контактов пока нет', loading: 'Загрузка…' };
export const groups: ContactGroup[] = [
    { letter: 'А', contacts: [{ id: 'alice', name: 'Алиса', detail: '@alice' }, { id: 'alex', name: 'Александр', detail: '@alex' }] },
    { letter: 'Д', contacts: [{ id: 'daria', name: 'Дарья', detail: '@daria' }] },
    { letter: 'М', contacts: [{ id: 'max', name: 'Максим', detail: '@max' }] },
    { letter: 'Н', contacts: [{ id: 'nina', name: 'Нина — очень длинное имя контакта для проверки переноса', detail: '@nina' }] },
];
export function useGroupStory(onClose: () => void): GroupCreateViewProps {
    const [query, setQuery] = useState('');
    const [name, setName] = useState('');
    const [step, setStep] = useState<'members' | 'details'>('members');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const selected = groups.flatMap(group => group.contacts).filter(contact => selectedIds.includes(contact.id));
    return { labels, groups: groups.map(group => ({ ...group, contacts: group.contacts.filter(contact => contact.name.toLowerCase().includes(query.toLowerCase())) })).filter(group => group.contacts.length),
        query, name, step, selected, count: `${selected.length}/255`, memberLimit: 255, pending: false, loading: false,
        canContinue: selected.length > 0 && (step === 'members' || Boolean(name.trim())),
        onQueryChange: setQuery, onNameChange: setName,
        onToggle: id => setSelectedIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]),
        onBack: () => { if (step === 'details') setStep('members'); else onClose(); }, onClose,
        onContinue: () => { if (step === 'members') setStep('details'); else onClose(); }, onRetry: () => {}, onFindContacts: onClose,
    };
}
