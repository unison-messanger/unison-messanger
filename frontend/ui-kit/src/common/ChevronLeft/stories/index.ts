import type { Meta, StoryObj } from '@storybook/react-vite';
import { ChevronLeft } from '../src';

const meta = {
    title: 'Media/Icons/ChevronLeft',
    component: ChevronLeft,
    args: { width: 24, height: 24 },
    argTypes: {
        width: { control: { type: 'number', min: 12, max: 96 } },
        height: { control: { type: 'number', min: 12, max: 96 } },
    },
} satisfies Meta<typeof ChevronLeft>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Large: Story = { args: { width: 48, height: 48 } };
