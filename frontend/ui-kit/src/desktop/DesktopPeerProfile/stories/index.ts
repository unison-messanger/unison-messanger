import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Avatar } from '../../../common/Avatar/src';
import { DesktopPeerProfile, type DesktopPeerProfileProps } from '../src';

const photos = ["data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='500' height='600'%3E%3Cdefs%3E%3ClinearGradient id='g' x2='1' y2='1'%3E%3Cstop stop-color='%234a829e'/%3E%3Cstop offset='1' stop-color='%231c293b'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath fill='url(%23g)' d='M0 0h500v600H0z'/%3E%3Ccircle cx='250' cy='220' r='85' fill='%23c5c6cf'/%3E%3Cpath d='M80 560a170 190 0 0 1 340 0' fill='%23c5c6cf'/%3E%3C/svg%3E", "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='500' height='600'%3E%3Cpath fill='%23795169' d='M0 0h500v600H0z'/%3E%3Ccircle cx='250' cy='240' r='150' fill='%23d0a080'/%3E%3C/svg%3E"];
function Example({ args, initialOpen = true }: { args: DesktopPeerProfileProps; initialOpen?: boolean }) {
    const [open, setOpen] = useState(initialOpen);
    const [origin, setOrigin] = useState<DesktopPeerProfileProps['origin']>();
    return createElement('div', { style: { padding: 20, display: 'flex', justifyContent: 'flex-end' } },
        createElement('button', { type: 'button', 'aria-label': 'Open profile', style: { border: 0, borderRadius: '50%', padding: 0 }, onClick: (event: React.MouseEvent<HTMLButtonElement>) => { setOrigin(event.currentTarget.getBoundingClientRect()); setOpen(true); } }, createElement(Avatar, { src: photos[0], name: args.displayName, size: 44 })),
        open ? createElement(DesktopPeerProfile, { ...args, origin, onClose: () => setOpen(false) }) : null,
    );
}
const meta = {
    title: 'Profile/DesktopPeerProfile', component: DesktopPeerProfile,
    args: {
        displayName: 'Александр Морозов', presenceLabel: 'В сети',
        avatars: photos.map((src, index) => ({ id: String(index), src })),
        actions: [
            { id: 'message', label: 'Написать', onClick: () => {} },
            { id: 'contact', label: 'В контакты', onClick: () => {} },
            { id: 'search', label: 'Поиск', onClick: () => {} },
            { id: 'more', label: 'Ещё', onClick: () => {} },
        ],
        details: [{ label: 'Имя пользователя', value: '@alex', onCopy: () => {}, copyLabel: 'Скопировать имя пользователя' }, { label: 'О себе', value: 'Дизайнер. Люблю путешествия и хорошие разговоры.' }],
        labels: { title: 'Профиль собеседника', close: 'Закрыть профиль', actions: 'Действия', photos: 'Аватарки', previousPhoto: 'Предыдущее фото', nextPhoto: 'Следующее фото', photoPosition: 'Фото {position} из {count}', expandPhoto: 'Раскрыть фотографии', collapsePhoto: 'Свернуть фотографии', loading: 'Загрузка…', error: 'Ошибка загрузки', retry: 'Повторить' },
        attachments: { media: [], files: [], mediaLabel: 'Медиа', filesLabel: 'Файлы', emptyLabel: 'Вложений пока нет', loadingLabel: 'Загрузка…', errorLabel: 'Ошибка загрузки', moreLabel: 'Загрузить ещё', onLoadMore: () => {} },
        onRetry: () => {}, onClose: () => {},
    },
} satisfies Meta<typeof DesktopPeerProfile>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { render: args => createElement(Example, { args }) };
export const OpenFromAvatar: Story = { render: args => createElement(Example, { args, initialOpen: false }) };
export const WithoutPhoto: Story = { args: { avatars: [] }, render: args => createElement(Example, { args }) };
export const Loading: Story = { args: { loading: true, details: [] }, render: args => createElement(Example, { args }) };
export const Failed: Story = { args: { error: 'Не удалось загрузить профиль' }, render: args => createElement(Example, { args }) };
export const LongName: Story = { args: { displayName: 'Александра-Екатерина Константинопольская' }, render: args => createElement(Example, { args }) };

export const OwnProfile: Story = { args: { actions: [], attachments: undefined, initiallyExpanded: false, onEdit: () => {}, editLabel: 'Изменить', labels: { ...meta.args.labels, title: 'Мой профиль' } }, render: args => createElement(Example, { args }) };

export const DockedPanel: Story = { args: { presentation: 'panel' }, render: args => createElement('div', { style: { width: 360, height: 760, maxWidth: '100%' } }, createElement(DesktopPeerProfile, args)) };

export const OwnPanelWithLogout: Story = { args: { presentation: 'panel', backButton: true, actions: [], attachments: undefined, initiallyExpanded: false,
    onEdit: () => {}, editLabel: 'Изменить', labels: { ...meta.args.labels, title: 'Мой профиль' }, onLogout: () => {}, logoutLabel: 'Выйти на этом устройстве' },
    render: args => createElement('div', { style: { width: 360, height: 760, maxWidth: '100%' } }, createElement(DesktopPeerProfile, args)),
};
export const LogoutPending: Story = { ...OwnPanelWithLogout, args: { ...OwnPanelWithLogout.args, logoutPending: true, logoutLabel: 'Выход…' } };
export const LogoutFailed: Story = { ...OwnPanelWithLogout, args: { ...OwnPanelWithLogout.args, logoutError: 'Не удалось выйти. Проверьте подключение и повторите попытку.' } };
