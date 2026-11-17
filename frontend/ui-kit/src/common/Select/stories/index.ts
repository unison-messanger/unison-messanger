import { createElement } from 'react';
import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';
import { Select } from '../src';
import { Text } from '../../Text/src';

const meta = {
    title: 'Forms/Select',
    component: Select,
    args: {
        label: 'Country',
        emptyMessage: 'Nothing found',
        openListLabel: 'Open list',
        closeListLabel: 'Close list',
        value: '',
        options: [{
            value: 'DE',
            label: 'Germany',
            icon: '🇩🇪',
            meta: '+49'
        }, {
            value: 'GB',
            label: 'United Kingdom',
            icon: '🇬🇧',
            meta: '+44'
        }, {
            value: 'US',
            label: 'United States',
            icon: '🇺🇸',
            meta: '+1'
        }, {
            value: 'RU',
            label: 'Russia',
            icon: '🇷🇺',
            meta: '+7'
        }],
        onChange: fn()
    },
    decorators: [Story => createElement('div', {
        className: 'sb-stack',
        style: {
            minHeight: 320
        },
        children: createElement(Story, null)
    })],
    render: function Render(args) {
        const [{ value }, updateArgs] = useArgs<ComponentProps<typeof Select>>();
        return createElement('div', {
            className: 'sb-stack',
            children: [
                createElement(Select, {
                    key: 'child-0',
                    ...args,
                    value,
                    onChange: nextValue => {
                        updateArgs({
                            value: nextValue
                        });
                        args.onChange(nextValue);
                    }
                }),
                createElement(Text<'output'>, {
                    as: 'output',
                    key: 'child-1',
                    className: 'sb-output',
                    children: ['Selected: ', value || 'none']
                }),
                createElement(Text<'p'>, {
                    as: 'p',
                    key: 'child-2',
                    className: 'sb-caption',
                    children: 'Open the list and type to filter countries.'
                }),
            ]
        });
    }
} satisfies Meta<typeof Select>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Searchable: Story = {};

export const Selected: Story = {
    args: {
        value: 'GB'
    }
};

export const NoOptions: Story = {
    args: {
        options: [],
        emptyMessage: 'No countries available'
    }
};
