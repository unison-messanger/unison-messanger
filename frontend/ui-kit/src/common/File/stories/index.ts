import type { Meta, StoryObj } from '@storybook/react-vite';
import { File } from '../src';

const meta = {
    title: 'Media/Icons/File',
    component: File,
    args: { width: 24, height: 24 },
    argTypes: {
        width: { control: { type: 'number', min: 12, max: 96 } },
        height: { control: { type: 'number', min: 12, max: 96 } },
    },
} satisfies Meta<typeof File>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Large: Story = { args: { width: 48, height: 48 } };
