import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { MobileChatSearchCalendar } from '../src';
import { Button } from '../../../common/Button/src';

const meta = {
    title: 'Chat/Mobile/SearchCalendar', component: MobileChatSearchCalendar,
    args: { locale: 'ru', initialDate: '2026-12-20', minDate: '2025-01-01', maxDate: '2026-12-20', title: 'Поиск по дате',
        closeLabel: 'Закрыть', doneLabel: 'Готово', monthLabel: 'Месяц', yearLabel: 'Год',
        previousMonthLabel: 'Предыдущий месяц', nextMonthLabel: 'Следующий месяц', errorLabel: 'Не удалось загрузить сообщения', onClose: fn(), onSelect: fn() },
    render: function Calendar(args) {
        const [open, setOpen] = useState(true);
        return open ? createElement(MobileChatSearchCalendar, { ...args, onClose: () => setOpen(false) })
            : createElement(Button, { onClick: () => setOpen(true), children: 'Открыть календарь' });
    },
} satisfies Meta<typeof MobileChatSearchCalendar>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const English: Story = { args: { locale: 'en', title: 'Search by date', closeLabel: 'Close', doneLabel: 'Done' } };
