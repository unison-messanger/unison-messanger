import { createElement } from 'react';
import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';
import { OtpInput } from '../src';
import { Text } from '../../Text/src';

const meta = {
    title: 'Forms/OtpInput',
    component: OtpInput,
    args: {
        label: 'Verification code',
        id: 'verification-code',
        value: '',
        length: 6,
        onChange: fn(),
        onComplete: fn()
    },
    argTypes: {
        length: {
            control: {
                type: 'number',
                min: 1,
                max: 10
            }
        }
    },
    render: function Render(args) {
        const [{ value }, updateArgs] = useArgs<ComponentProps<typeof OtpInput>>();
        const completed = value.length === args.length;
        return createElement('div', {
            className: 'sb-stack',
            children: [
                createElement(OtpInput, {
                    key: 'child-0',
                    ...args,
                    value,
                    onChange: nextValue => {
                        updateArgs({
                            value: nextValue
                        });
                        args.onChange(nextValue);
                    },
                    onComplete: code => {
                        args.onComplete?.(code);
                    }
                }),
                createElement(Text<'output'>, {
                    as: 'output',
                    key: 'child-1',
                    className: 'sb-output',
                    'aria-live': 'polite',
                    children: completed ? 'Code complete' : `${value.length}/${args.length} digits entered`
                }),
                createElement(Text<'p'>, {
                    as: 'p',
                    key: 'child-2',
                    className: 'sb-caption',
                    children: 'Type digits, paste a code, or use arrow keys and Backspace.'
                }),
            ]
        });
    }
} satisfies Meta<typeof OtpInput>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SixDigits: Story = {};

export const FourDigits: Story = {
    args: {
        length: 4
    }
};

export const PartiallyFilled: Story = {
    args: {
        value: '123'
    }
};

export const Disabled: Story = {
    args: {
        value: '123456',
        disabled: true
    }
};
