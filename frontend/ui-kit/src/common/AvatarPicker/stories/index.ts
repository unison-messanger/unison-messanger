import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { AvatarPicker, type AvatarPickerProps } from '../src';

const sampleImage = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#6079df"/><circle cx="48" cy="37" r="18" fill="#f8dcbb"/><path d="M10 96a38 38 0 0176 0" fill="#f5f5f5"/></svg>');

const meta = {
    title: 'Profile/AvatarPicker',
    component: AvatarPicker,
    args: {
        value: null,
        initials: 'AL',
        gradient: { from: '#6085db', to: '#7643a7' },
        chooseLabel: 'Choose avatar',
        removeLabel: 'Remove avatar',
        onFileSelect: fn(),
        onClear: fn(),
    },
} satisfies Meta<typeof AvatarPicker>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Initials: Story = {};
export const SingleInitial: Story = { args: { initials: 'A' } };
export const Empty: Story = { args: { initials: '' } };
export const Image: Story = { args: { value: sampleImage } };
export const Disabled: Story = { args: { value: sampleImage, disabled: true } };

function InteractivePicker(args: AvatarPickerProps) {
    const [value, setValue] = useState(args.value);
    return createElement(AvatarPicker, {
        ...args,
        value,
        onClear: () => { args.onClear(); setValue(null); },
        onFileSelect: (file) => {
            args.onFileSelect(file);
            const reader = new FileReader();
            reader.onload = () => { if (typeof reader.result === 'string') setValue(reader.result); };
            reader.readAsDataURL(file);
        },
    });
}
export const Interactive: Story = { render: (args) => createElement(InteractivePicker, args) };
