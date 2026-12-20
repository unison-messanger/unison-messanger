import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from '../../Button/src';
import { PageShell } from '../src';
import { UnisonLogo } from '../../UnisonLogo/src';
import { Text } from '../../Text/src';

const meta = {
    title: 'Layout/PageShell',
    component: PageShell,
    parameters: {
        layout: 'fullscreen'
    },
    args: {
        children: createElement('div', {
            className: 'sb-stack',
            children: [
                createElement(UnisonLogo, {
                    key: 'child-0',
                    size: 72
                }),
                createElement(Text<'h1'>, {
                    as: 'h1',
                    key: 'child-1',
                    style: {
                        fontSize: '2em',
                        fontWeight: 'bold',
                        margin: 0
                    },
                    children: 'Welcome to STREAM'
                }),
                createElement(Text<'p'>, {
                    as: 'p',
                    key: 'child-2',
                    style: {
                        margin: 0
                    },
                    children: 'Stay in touch with the people who matter.'
                }),
                createElement(Button, {
                    key: 'child-3',
                    fullWidth: true,
                    children: 'Continue'
                }),
            ]
        })
    },
    decorators: [Story => createElement('div', {
        className: 'sb-shell',
        children: createElement(Story, null)
    })]
} satisfies Meta<typeof PageShell>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Welcome: Story = {};

export const LongContent: Story = {
    args: {
        children: createElement('div', {
            className: 'sb-stack',
            children: [
                createElement(Text<'h1'>, {
                    as: 'h1',
                    key: 'child-0',
                    style: {
                        fontSize: '2em',
                        fontWeight: 'bold',
                        margin: 0
                    },
                    children: 'A scrollable page'
                }), Array.from({
                    length: 12
                }, (_, index) => createElement(Text<'p'>, {
                    as: 'p',
                    key: index,
                    style: {
                        margin: 0
                    },
                    children: ['Section ', index + 1, '. PageShell keeps content centered in a readable column and allows longer pages to scroll.']
                })),
            ]
        })
    }
};
