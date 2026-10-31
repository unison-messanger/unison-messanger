import { createElement } from 'react';
import type { ComponentProps } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useArgs } from 'storybook/preview-api';
import { fn } from 'storybook/test';
import { TelephoneInput } from '../src';
import { Text } from '../../Text/src';

const meta = {
    title: 'Forms/TelephoneInput',
    component: TelephoneInput,
    args: {
        label: 'Phone number',
        name: 'phone',
        id: 'phone',
        countryCode: 'US',
        dialCode: '1',
        value: '',
        onChange: fn()
    },
    decorators: [Story => createElement('div', {
        className: 'sb-stack',
        children: createElement(Story, null)
    })],
    render: function Render(args) {
        const [{ value, countryCode, dialCode }, updateArgs] = useArgs<ComponentProps<typeof TelephoneInput>>();
        return createElement('div', {
            className: 'sb-stack',
            children: [
                createElement(TelephoneInput, {
                    key: 'child-0',
                    ...args,
                    value,
                    countryCode,
                    dialCode,
                    onChange: (nextValue, rawValue, clearCountry) => {
                        updateArgs({
                            value: nextValue,
                            ...(clearCountry ? {
                                countryCode: '',
                                dialCode: ''
                            } : {})
                        });
                        args.onChange(nextValue, rawValue, clearCountry);
                    }
                }),
                createElement(Text<'output'>, {
                    as: 'output',
                    key: 'child-1',
                    className: 'sb-output',
                    children: ['National digits: ', value || 'none']
                }),
                createElement(Text<'p'>, {
                    as: 'p',
                    key: 'child-2',
                    className: 'sb-caption',
                    children: 'Country and dial code can be changed in Controls.'
                }),
            ]
        });
    }
} satisfies Meta<typeof TelephoneInput>;

export default meta;

type Story = StoryObj<typeof meta>;

export const UnitedStates: Story = {};

export const UnitedKingdom: Story = {
    args: {
        countryCode: 'GB',
        dialCode: '44',
        value: '7700900123'
    }
};

export const WithoutCountry: Story = {
    args: {
        countryCode: '',
        dialCode: ''
    }
};
