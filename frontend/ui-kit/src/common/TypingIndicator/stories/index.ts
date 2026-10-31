import type { Meta, StoryObj } from '@storybook/react-vite';
import { TypingIndicator } from '../src';

const meta = {
    title: 'Feedback/TypingIndicator',
    component: TypingIndicator,
    args: {
        label: 'Typing'
    }
} satisfies Meta<typeof TypingIndicator>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Typing: Story = {};

export const Localized: Story = {
    args: {
        label: 'Печатает'
    }
};
