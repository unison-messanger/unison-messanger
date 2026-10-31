import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ChatPreviewText } from '../src';

const meta = {
    title: 'Chat/ChatPreviewText',
    component: ChatPreviewText,
    args: {
        children: 'See you tomorrow!'
    },
    decorators: [Story => createElement('div', {
        style: {
            display: 'flex',
            width: 240
        },
        children: createElement(Story, null)
    })]
} satisfies Meta<typeof ChatPreviewText>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const LongMessage: Story = {
    args: {
        children: 'Alex: I have shared the updated design files for our next release.'
    }
};
