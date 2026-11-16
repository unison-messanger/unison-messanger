import type { Meta, StoryObj } from '@storybook/react-vite';
import { Trash } from '../src';

const meta = {
    title: 'Media/Icons/Trash',
    component: Trash,
    args: { width: 24, height: 24 },
} satisfies Meta<typeof Trash>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
