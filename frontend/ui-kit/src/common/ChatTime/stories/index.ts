import type { Meta, StoryObj } from '@storybook/react-vite';
import { ChatTime } from '../src';

const meta = {
    title: 'Chat/ChatTime',
    component: ChatTime,
    args: {
        value: '2026-10-27T10:42:00+03:00',
        children: '10:42'
    }
} satisfies Meta<typeof ChatTime>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Time: Story = {};

export const Date: Story = {
    args: {
        value: '2026-10-24T15:30:00+03:00',
        children: '24 Oct'
    }
};

export const LocalizedDate: Story = {
    args: {
        value: '2026-10-24T15:30:00+03:00',
        children: '24 окт.'
    }
};
