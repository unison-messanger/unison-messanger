import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Bookmark } from '../../Bookmark/src';
import { Check } from '../../Check/src';
import { Checks } from '../../Checks/src';
import { ChevronDown } from '../../ChevronDown/src';
import { ChevronLeft } from '../../ChevronLeft/src';
import { Copy } from '../../Copy/src';
import { Cross } from '../../Cross/src';
import { File } from '../../File/src';
import { Image } from '../../Image/src';
import { Menu } from '../../Menu/src';
import { Paperclip } from '../../Paperclip/src';
import { PaperPlane } from '../../PaperPlane/src';
import { Reply } from '../../Reply/src';
import { Search } from '../src';
import { Text } from '../../Text/src';
const icons = {
    Bookmark,
    Check,
    Checks,
    ChevronDown,
    ChevronLeft,
    Copy,
    Cross,
    File,
    Image,
    Menu,
    Paperclip,
    PaperPlane,
    Reply,
    Search
};

const meta = {
    title: 'Media/Icons',
    component: Search,
    args: {
        width: 24,
        height: 24
    },
    argTypes: {
        width: {
            control: {
                type: 'number',
                min: 12,
                max: 96
            }
        },
        height: {
            control: {
                type: 'number',
                min: 12,
                max: 96
            }
        }
    }
} satisfies Meta<typeof Search>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SearchIcon: Story = {};

export const Gallery: Story = {
    render: args => createElement('div', {
        className: 'sb-grid',
        children: Object.entries(icons).map(([name, Icon]) => createElement('div', {
            className: 'sb-sample',
            key: name,
            children: [
                createElement(Icon, {
                    key: 'child-0',
                    ...args
                }),
                createElement(Text, {
                    key: 'child-1',
                    className: 'sb-caption',
                    children: name
                }),
            ]
        }))
    })
};

export const Large: Story = {
    ...Gallery,
    args: {
        width: 40,
        height: 40
    }
};
