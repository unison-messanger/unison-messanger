import type { Meta, StoryObj } from '@storybook/react-vite';
import { More } from '../src';
const meta = { title: 'Icons/More', component: More } satisfies Meta<typeof More>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
