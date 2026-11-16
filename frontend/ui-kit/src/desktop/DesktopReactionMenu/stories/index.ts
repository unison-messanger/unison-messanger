import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Text } from '../../../common/Text/src';
import { DesktopReactionMenu } from '../src';

const meta = {
    title: 'Chat/Desktop/ReactionMenu',
    component: DesktopReactionMenu,
    args: {
        position: { left: 80, top: 180, width: 260, height: 65 },
        isMine: false,
        labels: { reactionMenu: 'Add reaction', messageMenu: 'Message actions', reply: 'Reply', copy: 'Copy', delete: 'Delete', reactions: { heart: 'Heart', clown: 'Clown', monkey: 'Monkey', laugh: 'Laugh', cry: 'Cry' } },
        onSelect: fn(),
        onReply: fn(),
        onCopy: fn(),
        deleteForMe: { label: 'Delete for me', onSelect: fn() },
        deleteForEveryone: { label: 'Delete for me and Alex', onSelect: fn() },
        onClose: fn(),
        children: createElement(Text<'div'>, { as: 'div', style: { padding: 16, borderRadius: 16, background: 'var(--bubble-theirs)' }, children: 'A message with reactions and actions' }),
    },
    decorators: [Story => createElement('div', { style: { minHeight: 420 }, children: createElement(Story) })],
} satisfies Meta<typeof DesktopReactionMenu>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const OwnMessage: Story = { args: { isMine: true } };
export const NearViewportEdge: Story = { args: { position: { left: 0, top: 0, width: 280, height: 65 } } };
