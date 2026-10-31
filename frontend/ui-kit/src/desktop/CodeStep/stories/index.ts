import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DesktopCodeStep, type DesktopCodeStepProps } from '../src';
const meta = {
    title: 'Desktop/Auth/CodeStep', component: DesktopCodeStep,
    args: {
        formattedPhone: '+44 7700 900123', code: '', codeLength: 6,
        codeLabel: 'Verification code', resendLabel: 'Resend code in 60 seconds',
        backLabel: 'Edit phone number', canResend: false,
        onCodeChange: fn(), onBack: fn(), onResend: fn(), onSubmit: fn(), onComplete: fn(),
    },
    decorators: [(Story) => createElement('div', { style: { width: 480, maxWidth: '100%' } }, createElement(Story))],
} satisfies Meta<typeof DesktopCodeStep>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Empty: Story = {};
export const Partial: Story = { args: { code: '123' } };
export const ResendAvailable: Story = { args: { canResend: true, resendLabel: 'Resend code' } };
export const Verifying: Story = { args: { code: '123456', disabled: true } };
export const Error: Story = { args: { error: 'This code is invalid. Try again.' } };
function InteractiveCodeStep(args: DesktopCodeStepProps) {
    const [code, setCode] = useState(args.code);
    return createElement(DesktopCodeStep, { ...args, code,
        onCodeChange: (value) => { args.onCodeChange(value); setCode(value); },
    });
}
export const Interactive: Story = { render: (args) => createElement(InteractiveCodeStep, args) };
