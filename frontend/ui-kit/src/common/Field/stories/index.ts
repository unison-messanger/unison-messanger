import { createElement } from 'react';
import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';
import { Field } from '../src';

const meta = {
    title: 'Forms/Field',
    component: Field,
    args: {
        id: 'display-name',
        name: 'displayName',
        label: 'Display name',
        value: '',
        onChange: fn()
    },
    decorators: [Story => createElement('div', {
        className: 'sb-stack',
        children: createElement(Story, null)
    })],
    render: function Render(args) {
        const [{ value }, updateArgs] = useArgs<ComponentProps<typeof Field>>();
        return createElement(Field, {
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
} satisfies Meta<typeof Field>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Filled: Story = {
    args: {
        value: 'Alex Morgan'
    }
};

export const Password: Story = {
    args: {
        id: 'password',
        name: 'password',
        label: 'Password',
        type: 'password'
    }
};
