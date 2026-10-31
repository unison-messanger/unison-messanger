import { createElement } from 'react';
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
