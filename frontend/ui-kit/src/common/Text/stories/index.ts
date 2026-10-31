import { createElement } from 'react';
import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import { Text } from '../src';

const meta = {
    title: 'Typography/Text',
    component: Text,
    args: {
        children: 'Text inherits the typography and color of its container.',
    },
    argTypes: {
        rows: {
            control: { type: 'number', min: 1, step: 1 },
            description: 'Maximum number of visible lines. Omit for unlimited text.',
        },
        as: {
            control: 'select',
            options: [
                'span', 'div', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'label',
                'strong', 'em', 'small', 'code', 'pre', 'blockquote', 'q', 'cite',
                'abbr', 'time', 'sub', 'sup', 'kbd', 'samp', 'output', 'address',
                'b', 'bdi', 'bdo', 'data', 'dd', 'del', 'dfn', 'dt', 'figcaption',
                'i', 'ins', 'legend', 'mark', 'rp', 'rt', 'ruby', 's', 'u', 'var',
                'text', 'title', 'tspan',
            ],
        },
    },
} satisfies Meta<typeof Text>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Span: Story = {};

export const Paragraph: Story = {
    args: {
        as: 'p',
        children: 'A paragraph can wrap across several lines while preserving the font, line height and color set by the surrounding layout.',
    },
    decorators: [(Story) => createElement('div', { style: { maxWidth: 320, lineHeight: 1.6 } }, createElement(Story))],
};

export const Heading: Story = {
    args: { as: 'h2', children: 'A semantic heading' },
    decorators: [(Story) => createElement('div', { style: { fontSize: 28, fontWeight: 600 } }, createElement(Story))],
};

export const HeadingLevels: Story = {
    render: () => createElement('div', { style: { display: 'grid', gap: 12 } },
        (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const).map((as, index) => (
            createElement(Text<typeof as>, {
                key: as,
                as,
                style: { fontSize: [36, 30, 24, 20, 18, 16][index], fontWeight: 600 },
            }, `${as.toUpperCase()}: A semantic heading rendered by Text`)
        )),
    ),
};

export const Label: Story = {
    render: () => createElement('div', { style: { display: 'grid', gap: 8 } },
        createElement(Text<'label'>, { as: 'label', htmlFor: 'text-story-name' }, 'Your name'),
        createElement('input', { id: 'text-story-name', type: 'text', autoComplete: 'given-name' }),
    ),
};

export const NativeAttributes: Story = {
    render: () => createElement(Text<'time'>, {
        as: 'time',
        dateTime: '2026-10-27T12:30:00+03:00',
        title: 'October 27, 2026 at 12:30 Moscow time',
        'aria-label': 'Published on October 27, 2026',
    }, 'October 27, 2026'),
};

export const Output: Story = {
    render: () => createElement(Text<'output'>, {
        as: 'output',
        name: 'total',
        'aria-label': 'Total price',
        'aria-live': 'polite',
    }, 'Total: $42'),
};

export const SvgText: Story = {
    render: () => createElement('svg', {
        viewBox: '0 0 240 80',
        width: 240,
        height: 80,
        role: 'img',
        'aria-labelledby': 'text-story-svg-title',
    },
    createElement(Text<'title'>, { as: 'title', id: 'text-story-svg-title' }, 'SVG typography rendered by Text'),
    createElement(Text<'text'>, {
        as: 'text', x: 12, y: 48,
        style: { fontSize: 24, fontWeight: 600, fill: 'currentColor' },
    }, 'Text inside SVG'),
    ),
};

export const NestedContent: Story = {
    render: () => createElement(Text<'p'>, { as: 'p' },
        'Text can contain ',
        createElement(Text<'strong'>, { as: 'strong', style: { fontWeight: 'bold' } }, 'emphasis'),
        ' and other inline content.',
    ),
};

const longText = 'Messages can contain detailed descriptions, useful context and additional information. Limit the visible number of lines to keep compact layouts readable, or leave the text unrestricted to display the entire message.';

const narrowContainer: Decorator = (Story) => createElement('div', {
    style: { width: 240, maxWidth: '100%', lineHeight: '24px', fontSize: 16 },
}, createElement(Story));

export const SingleLine: Story = {
    args: { rows: 1, children: longText },
    decorators: [narrowContainer],
};

export const TwoLines: Story = {
    args: { rows: 2, children: longText },
    decorators: [narrowContainer],
};

export const ThreeLines: Story = {
    args: { rows: 3, children: longText },
    decorators: [narrowContainer],
};

export const Unlimited: Story = {
    args: { rows: undefined, children: longText },
    decorators: [narrowContainer],
};

export const NestedTwoLines: Story = {
    args: { as: 'p', rows: 2 },
    decorators: [narrowContainer],
    render: (args) => createElement(Text<'p'>, { as: 'p', rows: args.rows },
        'Messages can contain ',
        createElement(Text<'strong'>, { as: 'strong', style: { fontWeight: 'bold' } }, 'detailed descriptions'),
        ', useful context and ',
        createElement(Text<'em'>, { as: 'em', style: { fontStyle: 'italic' } }, 'additional information'),
        '. Inline formatting remains available when text spans more than the maximum number of visible lines.',
    ),
};

export const NonPositiveRows: Story = {
    args: { rows: 0, children: longText },
    decorators: [narrowContainer],
};
