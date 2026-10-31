import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { FloatingLabel } from '../src';
import { Input } from '../../Input/src';

const meta = {
    title: 'Forms/FloatingLabel',
    component: FloatingLabel,
    args: {
        children: 'Display name',
        htmlFor: 'floating-label-demo',
        isFloating: false
    },
    render: args => createElement('div', {
        className: 'sb-stack',
        children: createElement('div', {
            style: {
                position: 'relative'
            },
            children: [
                createElement(Input, {
                    key: 'child-0',
                    id: args.htmlFor,
                    value: args.isFloating ? 'Alex Morgan' : '',
                    onChange: () => undefined
                }),
                createElement(FloatingLabel, {
                    key: 'child-1',
                    ...args
                }),
            ]
        })
    })
} satisfies Meta<typeof FloatingLabel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Resting: Story = {};

export const Floating: Story = {
    args: {
        isFloating: true
    }
};
