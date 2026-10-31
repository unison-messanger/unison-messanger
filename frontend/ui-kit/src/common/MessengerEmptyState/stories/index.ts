import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../Button/src';
import { MessengerEmptyState } from '../src';

const meta = {
    title: 'Chat/MessengerEmptyState',
    component: MessengerEmptyState,
    args: { title: 'Start a conversation', hint: 'Find friends to send your first message.' },
    decorators: [(Story) => createElement('div', { style: { display: 'flex', minHeight: 320, maxWidth: 480 }, children: createElement(Story) })],
} satisfies Meta<typeof MessengerEmptyState>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const WithAction: Story = { args: { action: createElement(Button, { variant: 'primary', children: 'Find friends' }) } };
export const EmptyPane: Story = { args: { title: 'Select a chat', hint: 'Choose a conversation from the list to start messaging.' } };
export const LongText: Story = { args: { title: 'There are no conversations in this workspace yet', hint: 'Search for someone by their name or username. New conversations will appear here as soon as you send a message.' } };
