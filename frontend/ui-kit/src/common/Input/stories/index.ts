import { createElement } from 'react';
import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';
import { Input } from '../src';

const meta = {
    title: 'Forms/Input',
    component: Input,
    args: {
        value: '',
        placeholder: 'Write a message',
        'aria-label': 'Message',
        onChange: fn()
    },
    decorators: [Story => createElement('div', {
        className: 'sb-stack',
        children: createElement(Story, null)
    })],
    render: function Render(args) {
        const [{ value }, updateArgs] = useArgs<ComponentProps<typeof Input>>();
        return createElement(Input, {
            ...args,
            value,
            onChange: nextValue => {
                updateArgs({
                    value: nextValue
                });
                args.onChange(nextValue);
            }
        });
    }
} satisfies Meta<typeof Input>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Filled: Story = {
    args: {
        value: 'Hello, STREAM!'
    }
};

export const Password: Story = {
    args: {
        type: 'password',
        value: 'secure-password',
        'aria-label': 'Password'
    }
};

export const Disabled: Story = {
    args: {
        disabled: true,
        value: 'Unavailable'
    }
};
