import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { RemoteIcon, type RemoteIconName } from '../src';
import { Text } from '../../Text/src';
const names: RemoteIconName[] = [
    'bookmark', 'check', 'checks', 'chevron-down', 'chevron-left', 'copy', 'cross',
    'file', 'image', 'menu', 'paperclip', 'paper-plane', 'reply', 'search',
];

const meta = {
    title: 'Media/RemoteIcon',
    component: RemoteIcon,
    args: { name: 'search', width: 24, height: 24 },
    argTypes: {
        name: { control: 'select', options: names },
        width: { control: { type: 'number', min: 12, max: 96 } },
        height: { control: { type: 'number', min: 12, max: 96 } },
    },
} satisfies Meta<typeof RemoteIcon>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Large: Story = { args: { width: 48, height: 48 } };

export const AllIcons: Story = {
    render: (args) => createElement('div', {
        className: 'sb-grid',
        children: names.map((name) => createElement('div', {
            className: 'sb-sample',
            key: name,
            children: [
                createElement(RemoteIcon, { ...args, name, key: 'icon' }),
                createElement(Text, { className: 'sb-caption', key: 'caption', children: name }),
            ],
        })),
    }),
};
