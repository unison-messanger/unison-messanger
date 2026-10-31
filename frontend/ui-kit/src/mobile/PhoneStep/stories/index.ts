import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { MobilePhoneStep, type MobilePhoneStepProps } from '../src';
import { Select } from '../../../common/Select/src';

const countrySelect = createElement(Select, {
    label: 'Country', value: 'GB', onChange: fn(),
    options: [{ value: 'GB', label: 'United Kingdom', meta: '+44' }],
});
const meta = {
    title: 'Mobile/Auth/PhoneStep',
    component: MobilePhoneStep,
    args: {
        countrySelect, countryCode: 'GB', dialCode: '+44', phone: '',
        phoneLabel: 'Phone number', submitLabel: 'Continue', isComplete: false,
        onPhoneChange: fn(), onSubmit: fn(),
    },
    decorators: [(Story) => createElement('div', { style: { width: 360, maxWidth: '100%' } }, createElement(Story))],
} satisfies Meta<typeof MobilePhoneStep>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Empty: Story = {};
export const Complete: Story = { args: { phone: '7700900123', isComplete: true } };
export const Sending: Story = { args: { phone: '7700900123', isComplete: true, isSubmitting: true } };
export const Error: Story = { args: { phone: '7700900123', isComplete: true, error: 'Could not send the verification code. Try again.' } };
function InteractivePhoneStep(args: MobilePhoneStepProps) {
    const [phone, setPhone] = useState(args.phone);
    return createElement(MobilePhoneStep, { ...args, phone, isComplete: phone.length === 10,
        onPhoneChange: (value, rawValue, clearCountry) => { args.onPhoneChange(value, rawValue, clearCountry); setPhone(value); },
    });
}
export const Interactive: Story = { render: (args) => createElement(InteractivePhoneStep, args) };
