import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { BottomSheet, type BottomSheetProps } from '../src';
import { Button } from '../../Button/src';
import { Text } from '../../Text/src';

function SheetExample(args: BottomSheetProps) {
    const [open, setOpen] = useState(args.open);
    return createElement('div', null,
        createElement(Button, { onClick: () => setOpen(true), children: 'Открыть панель' }),
        createElement(BottomSheet, { ...args, open, onClose: () => { args.onClose(); setOpen(false); } },
            createElement(BottomSheet.Handle),
            createElement(BottomSheet.Header, {
                trailing: createElement(BottomSheet.Close, { 'aria-label': 'Закрыть панель' }),
            }, createElement(BottomSheet.Title, null, 'Общая оболочка')),
            createElement(BottomSheet.Body, null, args.children),
            createElement(BottomSheet.Footer, null,
                createElement(BottomSheet.Close, { 'aria-label': 'Готово', children: 'Готово', style: { width: '100%', borderRadius: 16 } })),
        ),
    );
}

const meta = {
    title: 'Common/BottomSheet',
    component: BottomSheet,
    args: {
        open: true,
        onClose: fn(),
        onAfterClose: fn(),
        children: createElement(Text, { as: 'p' }, 'Высота подстраивается под содержимое. Закрыть можно кнопкой, по фону, клавишей Escape или свайпом за шапку.'),
    },
    render: SheetExample,
} satisfies Meta<typeof BottomSheet>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Content: Story = {};
export const Half: Story = { args: { size: 'half' } };
export const Full: Story = { args: { size: 'full' } };
export const CustomHeight: Story = { args: { height: '70dvh' } };
export const Scrollable: Story = {
    args: {
        size: 'half',
        children: Array.from({ length: 30 }, (_, index) => createElement(Text, { as: 'p', key: index }, `Строка ${index + 1}`)),
    },
};
export const Locked: Story = { args: { closeOnBackdrop: false, closeOnEsc: false, swipeToClose: false } };
