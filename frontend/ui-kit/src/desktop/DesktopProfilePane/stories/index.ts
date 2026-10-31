import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../../common/Button/src';
import { DesktopProfilePane, type DesktopProfilePaneProps } from '../src';

function ProfileExample(args: DesktopProfilePaneProps) {
    const [open, setOpen] = useState(args.open);
    return createElement('div', { style: { position: 'relative', display: 'flex', width: 740, maxWidth: '100%', height: 600, background: 'var(--background)' } },
        createElement('div', { style: { flex: 1, padding: 16 } }, createElement(Button, { onClick: () => setOpen(true), children: 'Open profile' })),
        createElement(DesktopProfilePane, { ...args, open, onClose: () => setOpen(false) }),
    );
}
const meta = {
    title: 'Layout/DesktopProfilePane',
    component: DesktopProfilePane,
    args: { displayName: 'Alex Morgan', usernameLabel: '@alex', bio: 'Designing thoughtful conversations.', title: 'Profile', closeLabel: 'Close profile', open: true, onClose: () => {} },
} satisfies Meta<typeof DesktopProfilePane>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = { render: (args) => createElement(ProfileExample, args) };
export const MinimalProfile: Story = { args: { usernameLabel: undefined, bio: undefined }, render: (args) => createElement(ProfileExample, args) };
export const LongProfile: Story = { args: { displayName: 'Alexandra Morgan Wilson', usernameLabel: '@alexandra_morgan_wilson', bio: 'A long profile biography describing interests, projects, and all of the things that make conversations interesting. '.repeat(10) }, render: (args) => createElement(ProfileExample, args) };
export const InitiallyClosed: Story = { args: { open: false }, render: (args) => createElement(ProfileExample, args) };
