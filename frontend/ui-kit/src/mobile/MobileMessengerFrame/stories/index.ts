import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../../common/Button/src';
import { MessengerEmptyState } from '../../../common/MessengerEmptyState/src';
import { MobileMessengerFrame } from '../src';
import { Text } from '../../../common/Text/src';

function SlidingExample() {
    const [showPane, setShowPane] = useState(false);
    return createElement('div', { style: { height: '100dvh', width: 390, maxWidth: '100%', margin: 'auto' } }, createElement(MobileMessengerFrame, {
        showPane, wallpaperPane: true,
        sidebar: createElement('div', { style: { padding: 20 } }, createElement(Text<'h2'>, { as: 'h2', style: { fontSize: '1.5em', fontWeight: 'bold', marginBlock: '0.83em' } }, 'Chats'), createElement(Button, { variant: 'primary', onClick: () => setShowPane(true), children: 'Open conversation' })),
        children: createElement('div', { style: { padding: 20 } }, createElement(Button, { onClick: () => setShowPane(false), children: 'Back to chats' }), createElement(Text<'p'>, { as: 'p', style: { marginBlock: '1em' } }, 'Conversation content is kept visible during the closing transition.')),
        bottomNavigation: createElement(Text<'div'>, { as: 'div', style: { position: 'absolute', bottom: 20, left: 20 }, children: 'Bottom navigation slot' }),
    }));
}
const meta = {
    title: 'Layout/MobileMessengerFrame',
    component: MobileMessengerFrame,
    parameters: { layout: 'fullscreen' },
    args: {
        showPane: false,
        sidebar: createElement(MessengerEmptyState, { title: 'Chats', hint: 'Your conversations appear here.' }),
        children: createElement(MessengerEmptyState, { title: 'Select a chat', hint: 'Choose a conversation to start messaging.' }),
    },
} satisfies Meta<typeof MobileMessengerFrame>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const SlidingPane: Story = { render: () => createElement(SlidingExample) };
export const OpenPane: Story = { args: { showPane: true, wallpaperPane: true } };
export const SettingsNavigation: Story = { args: { showPane: true, showBottomNavigationWithPane: true,
    bottomNavigation: createElement(Text, { style: { position: 'absolute', bottom: 20, left: 20 } }, 'Settings navigation'),
} };
