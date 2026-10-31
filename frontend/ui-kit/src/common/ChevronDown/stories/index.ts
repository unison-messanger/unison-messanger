import type { Meta, StoryObj } from '@storybook/react-vite';
import { ChevronDown } from '../src';

const meta = {
    title: 'Media/Icons/ChevronDown',
    component: ChevronDown,
    args: { width: 24, height: 24 },
    argTypes: {
        width: { control: { type: 'number', min: 12, max: 96 } },
        height: { control: { type: 'number', min: 12, max: 96 } },
    },
} satisfies Meta<typeof ChevronDown>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Large: Story = { args: { width: 48, height: 48 } };
