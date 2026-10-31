import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { REACTION_EMOJI_IDS, ReactionEmoji } from '../src';
import { Text } from '../../Text/src';

const meta = {
    title: 'Media/ReactionEmoji',
    component: ReactionEmoji,
    args: {
        id: 'heart',
        size: 48,
        animated: true
    },
    argTypes: {
        id: {
            control: 'select',
            options: REACTION_EMOJI_IDS
        },
        size: {
            control: {
                type: 'range',
                min: 16,
                max: 128,
                step: 8
            }
        }
    }
} satisfies Meta<typeof ReactionEmoji>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Animated: Story = {};

export const Static: Story = {
    args: {
        animated: false
    }
};

export const AllReactions: Story = {
    render: args => createElement('div', {
        className: 'sb-row',
        children: REACTION_EMOJI_IDS.map(id => createElement('div', {
            className: 'sb-sample',
            key: id,
            children: [
                createElement(ReactionEmoji, {
                    key: 'child-0',
                    ...args,
                    id
                }),
                createElement(Text, {
                    key: 'child-1',
                    className: 'sb-caption',
                    children: id
                }),
            ]
        }))
    })
};
