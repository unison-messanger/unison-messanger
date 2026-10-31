import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DropdownItem } from '../src';
import { Reply } from '../../Reply/src';
import { Text } from '../../Text/src';

const meta = {
    title: 'Navigation/DropdownItem',
    component: DropdownItem,
    args: { children: 'Reply', disabled: false, onClick: fn() },
    decorators: [(Story) => createElement('div', {
        role: 'menu',
        style: { minWidth: 200 },
        children: createElement(Story),
    })],
} satisfies Meta<typeof DropdownItem>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Disabled: Story = { args: { children: 'Delete for everyone', disabled: true } };

export const WithIcon: Story = {
    args: {
        children: createElement('span', {
            className: 'sb-row',
            children: [
                createElement(Reply, { width: 20, height: 20, key: 'icon' }),
                createElement(Text, { children: 'Reply to message', key: 'label' }),
            ],
        }),
    },
};
