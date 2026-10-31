import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ChatTitle } from '../src';

const meta = {
    title: 'Chat/ChatTitle',
    component: ChatTitle,
    args: {
        children: 'Design team'
    },
    decorators: [Story => createElement('div', {
        style: {
            display: 'flex',
            width: 240
        },
        children: createElement(Story, null)
    })]
} satisfies Meta<typeof ChatTitle>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const LongTitle: Story = {
    args: {
        children: 'Product design and development team announcements'
    }
};
