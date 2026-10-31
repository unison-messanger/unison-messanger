import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Avatar } from '../src';
import { Text } from '../../Text/src';
const avatarImage = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><rect width="160" height="160" fill="#c4b5fd"/><circle cx="80" cy="61" r="29" fill="#6d28d9"/><ellipse cx="80" cy="150" rx="60" ry="55" fill="#6d28d9"/></svg>')}`;

const meta = {
    title: 'Identity/Avatar',
    component: Avatar,
    args: {
        name: 'Alex Morgan',
        alt: 'Alex Morgan',
        size: 56
    },
    argTypes: {
        size: {
            control: {
                type: 'range',
                min: 24,
                max: 160,
                step: 8
            }
        }
    }
} satisfies Meta<typeof Avatar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Initial: Story = {};

export const Image: Story = {
    args: {
        src: avatarImage
    }
};

export const Unknown: Story = {
    args: {
        name: '?',
        alt: 'Unknown user'
    }
};

export const Sizes: Story = {
    render: args => createElement('div', {
        className: 'sb-row',
        children: [24, 40, 56, 80, 120].map(size => createElement('div', {
            className: 'sb-sample',
            key: size,
            children: [
                createElement(Avatar, {
                    key: 'child-0',
                    ...args,
                    size
                }),
                createElement(Text, {
                    key: 'child-1',
                    className: 'sb-caption',
                    children: [size, 'px']
                }),
            ]
        }))
    })
};
