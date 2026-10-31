import { createElement, useState, type FormEvent } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Avatar } from '../../Avatar/src';
import { Button } from '../../Button/src';
import { Input } from '../../Input/src';
import { MessengerShell } from '../src';
import { PaperPlane } from '../../PaperPlane/src';
import { PresenceIndicator } from '../../PresenceIndicator/src';
import { Text } from '../../Text/src';

function MessengerExample() {
    const [draft, setDraft] = useState('');
    const [messages, setMessages] = useState(['Hi! This layout combines the UI kit components.']);
    return createElement(MessengerShell, {
        children: [
            createElement('aside', {
                key: 'child-0',
                className: 'sb-sidebar',
                children: [
                    createElement(Text<'strong'>, {
                        as: 'strong',
                        style: { fontWeight: 'bold' },
                        key: 'child-0',
                        children: 'Messages'
                    }),
                    createElement('div', {
                        key: 'child-1',
                        className: 'sb-row',
                        children: [
                            createElement(Avatar, {
                                key: 'child-0',
                                name: 'Alex Morgan',
                                alt: 'Alex Morgan'
                            }),
                            createElement(Text, {
                                key: 'child-1',
                                children: 'Alex Morgan'
                            }),
                        ]
                    }),
                ]
            }),
            createElement('section', {
                key: 'child-1',
                className: 'sb-conversation',
                'aria-label': 'Conversation with Alex Morgan',
                children: [
                    createElement('header', {
                        key: 'child-0',
                        children: [
                            createElement(Text<'strong'>, {
                                as: 'strong',
                                style: { fontWeight: 'bold' },
                                key: 'child-0',
                                children: 'Alex Morgan'
                            }),
                            createElement('div', {
                                key: 'child-1',
                                children: createElement(PresenceIndicator, {
                                    presenceLabel: 'Online',
                                    isOnline: true
                                })
                            }),
                        ]
                    }),
                    createElement('div', {
                        key: 'child-1',
                        className: 'sb-stack',
                        style: {
                            flex: 1,
                            alignContent: 'end',
                            overflowY: 'auto'
                        },
                        'aria-live': 'polite',
                        children: messages.map((message, index) => createElement(Text<'div'>, {
                            as: 'div',
                            className: 'sb-message',
                            key: index,
                            children: message
                        }))
                    }),
                    createElement('form', {
                        key: 'child-2',
                        className: 'sb-row',
                        style: {
                            flexWrap: 'nowrap'
                        },
                        onSubmit: (event: FormEvent<HTMLFormElement>) => {
                            event.preventDefault();
                            if (!draft.trim())
                                return;
                            setMessages(current => [...current, draft.trim()]);
                            setDraft('');
                        },
                        children: [
                            createElement(Input, {
                                key: 'child-0',
                                value: draft,
                                onChange: setDraft,
                                placeholder: 'Write a message',
                                'aria-label': 'Message'
                            }),
                            createElement(Button, {
                                key: 'child-1',
                                type: 'submit',
                                variant: 'icon',
                                'aria-label': 'Send message',
                                disabled: !draft.trim(),
                                children: createElement(PaperPlane, null)
                            }),
                        ]
                    }),
                ]
            }),
        ]
    });
}

const meta = {
    title: 'Layout/MessengerShell',
    component: MessengerShell,
    parameters: {
        layout: 'fullscreen'
    },
    args: {
        children: null
    },
    render: () => createElement(MessengerExample, null)
} satisfies Meta<typeof MessengerShell>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Conversation: Story = {};
