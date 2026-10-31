import type { Meta, StoryObj } from '@storybook/react-vite';
import { PresenceIndicator } from '../src';

const meta = {
    title: 'Feedback/PresenceIndicator',
    component: PresenceIndicator,
    args: {
        presenceLabel: 'Online',
        isOnline: true
    }
} satisfies Meta<typeof PresenceIndicator>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Online: Story = {};

export const Offline: Story = {
    args: {
        presenceLabel: 'Last seen 5 minutes ago',
        isOnline: false
    }
};

export const Hidden: Story = {
    args: {
        presenceLabel: null,
        isOnline: false
    }
};
