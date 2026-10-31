import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Button } from '../../Button/src';
import { Field } from '../../Field/src';
import { Form } from '../src';
import { Text } from '../../Text/src';

const meta = {
    title: 'Forms/Form',
    component: Form,
    args: {
        onSubmit: fn(),
        children: null
    },
    render: function Render(args) {
        const [name, setName] = useState('');
        const [submittedName, setSubmittedName] = useState('');
        return createElement(Form, {
            ...args,
            className: 'sb-stack',
            onSubmit: event => {
                setSubmittedName(name);
                args.onSubmit(event);
            },
            children: [
                createElement(Field, {
                    key: 'child-0',
                    label: 'Display name',
                    id: 'profile-name',
                    name: 'name',
                    value: name,
                    onChange: setName
                }),
                createElement(Button, {
                    key: 'child-1',
                    type: 'submit',
                    disabled: !name.trim(),
                    children: 'Save profile'
                }),
                createElement(Text<'output'>, {
                    as: 'output',
                    key: 'child-2',
                    className: 'sb-output',
                    'aria-live': 'polite',
                    children: submittedName ? `Saved profile: ${submittedName}` : 'Enter a name and submit the form.'
                }),
            ]
        });
    }
} satisfies Meta<typeof Form>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Profile: Story = {};
