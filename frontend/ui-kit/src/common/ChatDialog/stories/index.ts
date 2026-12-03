import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../../Button/src';
import { ChatDialog, ChatDialogChoice, ChatDialogRow, ChatDialogSection } from '../src';

const meta = {
    title: 'Common/ChatDialog',
    component: ChatDialog,
} satisfies Meta<typeof ChatDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

function DialogExample() {
    const [open, setOpen] = useState(true);
    const [timer, setTimer] = useState('0');

    return open
        ? createElement(ChatDialog, {
            title: 'Conversation settings',
            closeLabel: 'Close',
            onClose: () => setOpen(false),
            children: [
                createElement(ChatDialogSection, {
                    key: 'timer',
                    title: 'Disappearing messages',
                    children: createElement(ChatDialogChoice, {
                        label: 'Delete after',
                        value: timer,
                        options: [{ value: '0', label: 'Off' }, { value: '86400', label: '1 day' }],
                        onChange: setTimer,
                    }),
                }),
                createElement(ChatDialogSection, {
                    key: 'members',
                    title: 'Members',
                    children: createElement(ChatDialogRow, { title: 'Elena', detail: 'Owner' }),
                }),
            ],
        })
        : createElement(Button, { onClick: () => setOpen(true), children: 'Open settings' });
}

export const ConversationSettings: Story = {
    args: { title: 'Conversation settings', closeLabel: 'Close', onClose: () => {}, children: null },
    render: () => createElement(DialogExample),
};
