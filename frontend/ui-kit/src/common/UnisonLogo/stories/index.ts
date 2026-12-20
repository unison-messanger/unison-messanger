import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { UnisonLogo } from '../src';
import { Text } from '../../Text/src';

const meta = {
    title: 'Identity/STREAM Logo',
    component: UnisonLogo,
    args: {
        size: 80,
        title: 'STREAM'
    },
    argTypes: {
        size: {
            control: {
                type: 'range',
                min: 24,
                max: 192,
                step: 8
            }
        }
    }
} satisfies Meta<typeof UnisonLogo>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Sizes: Story = {
    render: args => createElement('div', {
        className: 'sb-row',
        children: [32, 64, 96, 128].map(size => createElement('div', {
            className: 'sb-sample',
            key: size,
            children: [
                createElement(UnisonLogo, {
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
