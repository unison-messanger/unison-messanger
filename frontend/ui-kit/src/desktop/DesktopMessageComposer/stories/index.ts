import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DesktopMessageComposer } from '../src';
import { userEvent, within } from 'storybook/test';
const meta = {
    title: 'Chat/Desktop/MessageComposer',
    component: DesktopMessageComposer,
    args: { labels: { attachFile: 'Attach file', attachPhotoOrVideo: 'Photo or video', removeAttachment: 'Remove attachment', replyTo: 'Reply to', messagePlaceholder: 'Write a message…', send: 'Send' }, onSend: fn(async () => undefined), onTypingChange: fn() },
    decorators: [Story => createElement('div', { style: { position: 'relative', width: '100%', minHeight: 200 }, children: createElement(Story) })],
} satisfies Meta<typeof DesktopMessageComposer>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
export const Reply: Story = { args: { replyTo: { authorLabel: 'Reply to Anna', content: 'Please review the attached document when you have a moment.' } } };
export const WithText: Story = {
    play: async ({ canvasElement }) => {
        const input = within(canvasElement).getByRole('textbox');
        await userEvent.type(input, 'See you tomorrow!');
    },
};
export const WithAttachment: Story = {
    play: async ({ canvasElement }) => {
        const input = canvasElement.querySelectorAll<HTMLInputElement>('input[type="file"]')[1];
        await userEvent.upload(input, new File(['Meeting notes'], 'meeting-notes.txt', { type: 'text/plain' }));
    },
};
