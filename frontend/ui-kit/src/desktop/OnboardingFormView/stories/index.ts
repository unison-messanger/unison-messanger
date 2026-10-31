import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DesktopOnboardingFormView, type DesktopOnboardingFormViewProps } from '../src';
import { AvatarPicker } from '../../../common/AvatarPicker/src';
const meta = {
    title: 'Desktop/Profile/OnboardingFormView', component: DesktopOnboardingFormView,
    args: {
        hint: 'Tell us a little about yourself.',
        labels: { firstName: 'First name', lastName: 'Last name', username: 'Username', bio: 'Bio', submit: 'Continue' },
        avatarPicker: createElement(AvatarPicker, {
            value: null, initials: 'AL', gradient: { from: '#6085db', to: '#7643a7' },
            chooseLabel: 'Choose avatar', removeLabel: 'Remove avatar', onFileSelect: fn(), onClear: fn(),
        }),
        firstName: '', lastName: '', username: '', bio: '', maxNameLength: 32, maxUsernameLength: 32, maxBioLength: 50,
        isComplete: false, onFirstNameChange: fn(), onLastNameChange: fn(), onUsernameChange: fn(), onBioChange: fn(), onSubmit: fn(),
    },
    decorators: [(Story) => createElement('div', { style: { width: 480, maxWidth: '100%' } }, createElement(Story))],
} satisfies Meta<typeof DesktopOnboardingFormView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Empty: Story = {};
export const Complete: Story = { args: { firstName: 'Anna', lastName: 'Lee', username: 'annalee', bio: 'Designing useful things.', isComplete: true } };
export const Saving: Story = { args: { firstName: 'Anna', username: 'annalee', isComplete: true, isSubmitting: true } };
export const Error: Story = { args: { firstName: 'Anna', username: 'annalee', isComplete: true, error: 'This username is already taken.' } };
export const MaximumLength: Story = { args: { firstName: 'Alexandra Alexandra Alexandra Al', username: 'alexandra_alexandra_alexandra_ale', bio: 'A very long biography filling all available space.', isComplete: true } };
function InteractiveForm(args: DesktopOnboardingFormViewProps) {
    const [firstName, setFirstName] = useState(args.firstName);
    const [lastName, setLastName] = useState(args.lastName);
    const [username, setUsername] = useState(args.username);
    const [bio, setBio] = useState(args.bio);
    return createElement(DesktopOnboardingFormView, { ...args, firstName, lastName, username, bio,
        isComplete: firstName.trim().length > 0 && username.trim().length >= 3,
        onFirstNameChange: (value) => { args.onFirstNameChange(value); setFirstName(value); },
        onLastNameChange: (value) => { args.onLastNameChange(value); setLastName(value); },
        onUsernameChange: (value) => { args.onUsernameChange(value); setUsername(value); },
        onBioChange: (value) => { args.onBioChange(value); setBio(value); },
    });
}
export const Interactive: Story = { render: (args) => createElement(InteractiveForm, args) };
