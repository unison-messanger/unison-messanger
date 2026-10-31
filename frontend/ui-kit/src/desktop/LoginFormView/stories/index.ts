import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DesktopLoginFormView } from '../src';
import { DesktopPhoneStep } from '../../PhoneStep/src';
import { DesktopCodeStep } from '../../CodeStep/src';
import { Select } from '../../../common/Select/src';
const meta = {
    title: 'Desktop/Auth/LoginFormView', component: DesktopLoginFormView,
    args: {
        step: 1, shouldAnimate: true,
        phoneHint: 'Enter your phone number to sign in.',
        codeHint: 'Enter the verification code we sent you.',
        phoneStep: createElement(DesktopPhoneStep, {
            countrySelect: createElement(Select, { label: 'Country', value: 'GB', onChange: fn(), options: [{ value: 'GB', label: 'United Kingdom' }] }),
            countryCode: 'GB', dialCode: '+44', phone: '7700900123', phoneLabel: 'Phone number',
            submitLabel: 'Continue', isComplete: true, onPhoneChange: fn(), onSubmit: fn(),
        }),
        codeStep: createElement(DesktopCodeStep, {
            formattedPhone: '+44 7700 900123', code: '', codeLength: 6,
            codeLabel: 'Verification code', resendLabel: 'Resend code in 60 seconds',
            backLabel: 'Edit phone number', canResend: false,
            onCodeChange: fn(), onBack: fn(), onResend: fn(), onSubmit: fn(), onComplete: fn(),
        }),
    },
    decorators: [(Story) => createElement('div', { style: { width: 480, maxWidth: '100%' } }, createElement(Story))],
} satisfies Meta<typeof DesktopLoginFormView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Phone: Story = {};
export const Code: Story = { args: { step: 2 } };
export const WithoutAnimation: Story = { args: { step: 2, shouldAnimate: false } };
