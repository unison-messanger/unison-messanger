import type { Meta, StoryObj } from '@storybook/react-vite';
import { UnreadBadge } from '../src';

const meta = {
    title: 'Chat/UnreadBadge',
    component: UnreadBadge,
    args: {
        count: 1
    },
    argTypes: {
        count: {
            control: {
                type: 'number'
            }
        }
    }
} satisfies Meta<typeof UnreadBadge>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Single: Story = {};

export const Many: Story = {
    args: {
        count: 1234
    }
};

export const Zero: Story = {
    args: {
        count: 0
    }
};

export const Negative: Story = {
    args: {
        count: -1
    }
};
