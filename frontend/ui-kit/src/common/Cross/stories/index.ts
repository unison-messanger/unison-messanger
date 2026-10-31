import type { Meta, StoryObj } from '@storybook/react-vite';
import { Cross } from '../src';

const meta = {
    title: 'Media/Icons/Cross',
    component: Cross,
    args: { width: 24, height: 24 },
    argTypes: {
        width: { control: { type: 'number', min: 12, max: 96 } },
        height: { control: { type: 'number', min: 12, max: 96 } },
    },
} satisfies Meta<typeof Cross>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Large: Story = { args: { width: 48, height: 48 } };
