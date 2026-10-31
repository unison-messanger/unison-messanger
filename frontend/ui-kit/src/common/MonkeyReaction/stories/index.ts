import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MonkeyReaction } from '../src';
import { Text } from '../../Text/src';

const meta = {
    title: 'Media/Reactions/MonkeyReaction',
    component: MonkeyReaction,
    args: { size: 48, animated: true },
    argTypes: { size: { control: { type: 'range', min: 16, max: 128, step: 8 } } },
} satisfies Meta<typeof MonkeyReaction>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Animated: Story = {};

export const Static: Story = { args: { animated: false } };

export const Sizes: Story = {
    render: (args) => createElement('div', {
        className: 'sb-row',
        children: [16, 24, 48, 96].map((size) => createElement('div', {
            className: 'sb-sample',
            key: size,
            children: [
                createElement(MonkeyReaction, { ...args, size, key: 'reaction' }),
                createElement(Text, { className: 'sb-caption', key: 'caption', children: `${size}px` }),
            ],
        })),
    }),
};
