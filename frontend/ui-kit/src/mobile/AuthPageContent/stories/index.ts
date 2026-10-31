import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { MobileAuthPageContent } from '../src';
import { Button } from '../../../common/Button/src';
import { Field } from '../../../common/Field/src';

const meta = {
    title: 'Mobile/AuthPageContent', component: MobileAuthPageContent,
    args: { children: createElement(Button, { children: 'Continue', fullWidth: true }) },
    decorators: [(Story) => createElement('div', { style: { width: '100%', maxWidth: 440 }, children: createElement(Story) })],
} satisfies Meta<typeof MobileAuthPageContent>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const WithField: Story = { args: { children: createElement(Field, { label: 'Name', name: 'name', id: 'name', value: 'Alex', onChange: () => {} }) } };
