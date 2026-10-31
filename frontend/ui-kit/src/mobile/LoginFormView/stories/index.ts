import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { MobileLoginFormView } from '../src';
import { MobilePhoneStep } from '../../PhoneStep/src';
import { MobileCodeStep } from '../../CodeStep/src';
import { Select } from '../../../common/Select/src';
const meta = {
    title: 'Mobile/Auth/LoginFormView', component: MobileLoginFormView,
    args: {
        step: 1, shouldAnimate: true,
        phoneHint: 'Enter your phone number to sign in.',
        codeHint: 'Enter the verification code we sent you.',
        phoneStep: createElement(MobilePhoneStep, {
            countrySelect: createElement(Select, { label: 'Country', value: 'GB', onChange: fn(), options: [{ value: 'GB', label: 'United Kingdom' }] }),
            countryCode: 'GB', dialCode: '+44', phone: '7700900123', phoneLabel: 'Phone number',
            submitLabel: 'Continue', isComplete: true, onPhoneChange: fn(), onSubmit: fn(),
        }),
        codeStep: createElement(MobileCodeStep, {
            formattedPhone: '+44 7700 900123', code: '', codeLength: 6,
            codeLabel: 'Verification code', resendLabel: 'Resend code in 60 seconds',
            backLabel: 'Edit phone number', canResend: false,
            onCodeChange: fn(), onBack: fn(), onResend: fn(), onSubmit: fn(), onComplete: fn(),
        }),
    },
    decorators: [(Story) => createElement('div', { style: { width: 360, maxWidth: '100%' } }, createElement(Story))],
} satisfies Meta<typeof MobileLoginFormView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Phone: Story = {};
export const Code: Story = { args: { step: 2 } };
export const WithoutAnimation: Story = { args: { step: 2, shouldAnimate: false } };
