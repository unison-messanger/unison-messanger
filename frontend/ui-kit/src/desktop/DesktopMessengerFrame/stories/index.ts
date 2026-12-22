import { DesktopChatPane } from '../../DesktopChatPane/src';
import { DesktopChatHeader } from '../../DesktopChatHeader/src';
import { DesktopChatSidebarHeader } from '../../DesktopChatSidebarHeader/src';
import { DesktopChatList } from '../../ChatList/src';
import { DesktopChatListItem } from '../../ChatListItem/src';
import { DesktopMessageComposer } from '../../DesktopMessageComposer/src';
import { DesktopMessageList } from '../../DesktopMessageList/src';
import { DesktopPeerProfile } from '../../DesktopPeerProfile/src';
import { MessageBubble } from '../../../common/MessageBubble/src';
import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../../common/Button/src';
import { MessengerEmptyState } from '../../../common/MessengerEmptyState/src';
import { DesktopMessengerFrame } from '../src';
import { Text } from '../../../common/Text/src';

const meta = {
    title: 'Layout/DesktopMessengerFrame',
    component: DesktopMessengerFrame,
    parameters: { layout: 'fullscreen' },
    args: {
        sidebar: createElement(MessengerEmptyState, { title: 'Chats', hint: 'Your conversations appear here.' }),
        children: createElement(MessengerEmptyState, { title: 'Select a chat', hint: 'Choose a conversation to start messaging.' }),
    },
} satisfies Meta<typeof DesktopMessengerFrame>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Conversation: Story = { args: { children: createElement('div', { style: { padding: 32 } }, createElement(Text<'h2'>, { as: 'h2', style: { fontSize: '1.5em', fontWeight: 'bold', marginBlock: '0.83em' } }, 'Conversation'), createElement(Button, { children: 'Send a message' })) } };

function ThreeColumnMessenger({ initialPeer = false, initialOwn = false }: { initialPeer?: boolean; initialOwn?: boolean }) {
    const [peerOpen, setPeerOpen] = useState(initialPeer);
    const [ownOpen, setOwnOpen] = useState(initialOwn);
    const [query, setQuery] = useState('');
    const profileLabels = { title: 'Профиль собеседника', close: 'Закрыть профиль собеседника', actions: 'Действия',
        photos: 'Фотографии', previousPhoto: 'Предыдущее фото', nextPhoto: 'Следующее фото', photoPosition: 'Фото {position} из {count}',
        expandPhoto: 'Раскрыть фотографии', collapsePhoto: 'Свернуть фотографии', loading: 'Загрузка…', error: 'Ошибка', retry: 'Повторить' };
    const peer = createElement(DesktopPeerProfile, { presentation: 'panel', displayName: 'Анна Петрова', presenceLabel: 'Была недавно', avatars: [],
        labels: profileLabels, onClose: () => setPeerOpen(false), onRetry: () => {},
        actions: [{ id: 'message', label: 'Написать', onClick: () => setPeerOpen(false) }, { id: 'contact', label: 'В контакты', onClick: () => {} }, { id: 'search', label: 'Поиск', onClick: () => {} }],
        details: [{ label: 'Имя пользователя', value: '@anna' }, { label: 'О себе', value: 'Дизайнер. Люблю путешествия и хорошие разговоры.' }],
        attachments: { media: [], files: [], mediaLabel: 'Медиа', filesLabel: 'Файлы', emptyLabel: 'Вложений пока нет', loadingLabel: 'Загрузка…', errorLabel: 'Ошибка', moreLabel: 'Ещё', onLoadMore: () => {} },
    });
    const sidebar = ownOpen ? createElement(DesktopPeerProfile, { presentation: 'panel', backButton: true,
        displayName: 'Арсений', avatars: [], actions: [],
        labels: { ...profileLabels, title: 'Мой профиль', close: 'К списку чатов' },
        details: [{ label: 'Имя пользователя', value: '@arseny' }, { label: 'О себе', value: 'Создаю удобные интерфейсы.' }],
        editLabel: 'Изменить', onEdit: () => {}, onRetry: () => {}, onClose: () => setOwnOpen(false),
    }) : createElement('div', { style: { display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%' } },
        createElement(DesktopChatSidebarHeader, { displayName: 'Арсений', onOpenProfile: () => setOwnOpen(true), menuLabel: 'Главное меню', searchPlaceholder: 'Поиск', searchQuery: query, onSearchQueryChange: setQuery }),
        createElement(DesktopChatList, { items: ['Анна Петрова', 'Команда', 'Максим'].filter(name => name.toLowerCase().includes(query.toLowerCase())).map((name, index) => ({ key: name, content: createElement(DesktopChatListItem, {
            link: createElement('a', { href: '#chat', onClick: event => { event.preventDefault(); setPeerOpen(false); } }),
            title: name, preview: index ? 'До встречи!' : 'Да, всё готово', dateTime: '2026-12-22T10:00:00Z', time: '13:00', isActive: index === 0,
        }) })) }),
    );
    return createElement(DesktopMessengerFrame, { sidebar, sidebarContentKey: ownOpen ? 'profile' : 'chats', children: createElement(DesktopChatPane, {
        sidePanel: peerOpen ? peer : null,
        header: createElement(DesktopChatHeader, { title: 'Анна Петрова', indicator: createElement(Text, { style: { color: 'var(--field-label)' } }, 'Была недавно'),
            onOpenProfile: () => setPeerOpen(open => !open), profileLabel: 'Открыть профиль собеседника',
            onSearchHistory: () => {}, searchHistoryLabel: 'Поиск в переписке', onOpenDetails: () => {}, detailsLabel: 'О чате' }),
        composer: createElement(DesktopMessageComposer, { labels: { attachFile: 'Файл', attachPhotoOrVideo: 'Фото или видео', removeAttachment: 'Убрать', replyTo: 'Ответ', messagePlaceholder: 'Сообщение', send: 'Отправить' }, onSend: async () => {} }),
        children: createElement(DesktopMessageList, { items: [
            { id: '1', isMine: false, content: createElement(MessageBubble, { isMine: false, content: 'Привет! Как продвигается проект?', timeLabel: '12:58', createdAt: '2026-12-22T09:58:00Z' }) },
            { id: '2', isMine: true, content: createElement(MessageBubble, { isMine: true, content: 'Привет! Осталось проверить интерфейс.', timeLabel: '12:59', createdAt: '2026-12-22T09:59:00Z' }) },
        ] }),
    }) });
}
export const ChatLayout: Story = { render: () => createElement(ThreeColumnMessenger) };
export const PeerPanel: Story = { render: () => createElement(ThreeColumnMessenger, { initialPeer: true }) };
export const BothProfiles: Story = { render: () => createElement(ThreeColumnMessenger, { initialPeer: true, initialOwn: true }) };
