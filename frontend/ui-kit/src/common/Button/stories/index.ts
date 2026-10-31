import { createElement, Fragment } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Button } from '../src';
import { PaperPlane } from '../../PaperPlane/src';
import { Text } from '../../Text/src';

const meta = {
    title: 'Actions/Button',
    component: Button,
    args: {
        children: 'Send message',
        variant: 'primary',
        disabled: false,
        fullWidth: false,
        onClick: fn()
    },
    argTypes: {
        variant: {
            control: 'select',
            options: ['primary', 'secondary', 'tertiary', 'ghost', 'link', 'icon']
        }
    }
} satisfies Meta<typeof Button>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Primary: Story = {};

export const Secondary: Story = {
    args: {
        variant: 'secondary'
    }
};

export const Tertiary: Story = {
    args: {
        variant: 'tertiary'
    }
};

export const Ghost: Story = {
    args: {
        variant: 'ghost'
    }
};

export const Link: Story = {
    args: {
        variant: 'link',
        children: 'Resend code'
    }
};

export const Disabled: Story = {
    args: {
        disabled: true
    }
};

export const WithIcon: Story = {
    args: {
        children: createElement(Fragment, {
            children: [
                createElement(PaperPlane, {
                    key: 'child-0',
                    width: 20,
                    height: 20
                }),
                createElement(Text, { key: 'label', children: ' Send message' }),
            ]
        })
    }
};

export const IconOnly: Story = {
    args: {
        variant: 'icon',
        'aria-label': 'Send message',
        children: createElement(PaperPlane, {
            width: 24,
            height: 24
        })
    }
};

export const FullWidth: Story = {
    args: {
        fullWidth: true
    },
    decorators: [Story => createElement('div', {
        className: 'sb-stack',
        children: createElement(Story, null)
    })]
};
