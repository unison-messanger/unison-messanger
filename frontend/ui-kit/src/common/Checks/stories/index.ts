import type { Meta, StoryObj } from '@storybook/react-vite';
import { Checks } from '../src';

const meta = {
    title: 'Media/Icons/Checks',
    component: Checks,
    args: { width: 24, height: 24 },
    argTypes: {
        width: { control: { type: 'number', min: 12, max: 96 } },
        height: { control: { type: 'number', min: 12, max: 96 } },
    },
} satisfies Meta<typeof Checks>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Large: Story = { args: { width: 48, height: 48 } };
