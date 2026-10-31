import type { Meta, StoryObj } from '@storybook/react-vite';
import { AuthLoading } from '../src';

const meta = {
    title: 'Feedback/AuthLoading',
    component: AuthLoading,
    args: {
        label: 'Restoring your session…'
    },
    parameters: {
        layout: 'fullscreen'
    }
} satisfies Meta<typeof AuthLoading>;

export default meta;

type Story = StoryObj<typeof meta>;

export const RestoringSession: Story = {};

export const Localized: Story = {
    args: {
        label: 'Загрузка…'
    }
};
