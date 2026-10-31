import { createElement, useState, type ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';
import { Button } from '../../Button/src';
import { Dropdown } from '../src';
import { DropdownItem } from '../../DropdownItem/src';
import { Text } from '../../Text/src';

const meta = {
    title: 'Navigation/Dropdown',
    component: Dropdown,
    args: {
        trigger: createElement(Button, {
            variant: 'secondary',
            children: 'Message actions'
        }),
        children: null,
        align: 'start',
        open: false,
        onOpenChange: fn()
    },
    argTypes: {
        align: {
            control: 'inline-radio',
            options: ['start', 'end']
        }
    },
    render: function Render(args) {
        const [{ open }, updateArgs] = useArgs<ComponentProps<typeof Dropdown>>();
        const [selected, setSelected] = useState('');
        return createElement('div', {
            className: 'sb-stack',
            style: {
                minHeight: 280
            },
            children: [
                createElement(Dropdown, {
                    key: 'child-0',
                    ...args,
                    open,
                    onOpenChange: nextOpen => {
                        updateArgs({
                            open: nextOpen
                        });
                        args.onOpenChange?.(nextOpen);
                    },
                    children: [
                        createElement(DropdownItem, {
                            key: 'child-0',
                            onClick: () => setSelected('Reply'),
                            children: 'Reply'
                        }),
                        createElement(DropdownItem, {
                            key: 'child-1',
                            onClick: () => setSelected('Copy text'),
                            children: 'Copy text'
                        }),
                        createElement(DropdownItem, {
                            key: 'child-2',
                            onClick: () => setSelected('Save message'),
                            children: 'Save message'
                        }),
                        createElement(DropdownItem, {
                            key: 'child-3',
                            disabled: true,
                            children: 'Delete for everyone'
                        }),
                    ]
                }),
                createElement(Text<'output'>, {
                    as: 'output',
                    key: 'child-1',
                    className: 'sb-output',
                    'aria-live': 'polite',
                    children: selected ? `Selected: ${selected}` : 'Choose an action from the menu.'
                }),
            ]
        });
    }
} satisfies Meta<typeof Dropdown>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Interactive: Story = {};

export const InitiallyOpen: Story = {
    args: {
        open: true
    }
};

export const AlignEnd: Story = {
    args: {
        align: 'end',
        open: true
    }
};
