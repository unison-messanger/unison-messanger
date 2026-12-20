import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { MobileChatSearchToolbar } from '../src';

const meta = {
    title: 'Chat/Mobile/SearchToolbar', component: MobileChatSearchToolbar,
    args: { searching: true, counterLabel: '1 из 23 548', busyLabel: 'Поиск…', listMode: false, toggleLabel: 'Показать списком',
        previousLabel: 'Предыдущее совпадение', nextLabel: 'Следующее совпадение', latestLabel: 'К последним сообщениям',
        canPrevious: false, canNext: true, onPrevious: fn(), onNext: fn(), onToggleList: fn(),
        calendar: { locale: 'ru', title: 'Поиск по дате', closeLabel: 'Закрыть', doneLabel: 'Готово', monthLabel: 'Месяц', yearLabel: 'Год',
            previousMonthLabel: 'Предыдущий месяц', nextMonthLabel: 'Следующий месяц', errorLabel: 'Не удалось загрузить сообщения', onSelect: fn() } },
    decorators: [Story => createElement('div', { style: { position: 'relative', height: 240 }, children: createElement(Story) })],
} satisfies Meta<typeof MobileChatSearchToolbar>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const EmptyQuery: Story = { args: { counterLabel: undefined } };
export const ResultsList: Story = { args: { listMode: true, counterLabel: 'Сообщений: 78', toggleLabel: 'Показать как чат' } };
