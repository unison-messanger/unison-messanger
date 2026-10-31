import { createElement } from 'react';
import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';
import { TextArea } from '../src';

const meta = {
    title: 'Forms/TextArea',
    component: TextArea,
    args: {
        label: 'About you',
        name: 'bio',
        id: 'bio',
        value: '',
        rows: 3,
        onChange: fn()
    },
    decorators: [Story => createElement('div', {
        className: 'sb-stack',
        children: createElement(Story, null)
    })],
    render: function Render(args) {
        const [{ value }, updateArgs] = useArgs<ComponentProps<typeof TextArea>>();
        return createElement(TextArea, {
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
} satisfies Meta<typeof TextArea>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const WithCounter: Story = {
    args: {
        value: 'Available for a chat.',
        maxLength: 120,
        showCounter: true
    }
};

export const AtCharacterLimit: Story = {
    args: {
        value: 'Hello, Unison!',
        maxLength: 14,
        showCounter: true
    }
};
