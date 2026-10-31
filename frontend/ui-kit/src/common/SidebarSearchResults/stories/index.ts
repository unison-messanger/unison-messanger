import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SidebarSearchResults } from '../src';
import { Text } from '../../Text/src';

const meta = {
    title: 'Chat/SidebarSearchResults',
    component: SidebarSearchResults,
    decorators: [(Story) => createElement('div', { style: { display: 'flex', height: 400, maxWidth: 360 }, children: createElement(Story) })],
    args: { statuses: [], sections: [] },
} satisfies Meta<typeof SidebarSearchResults>;
export default meta;
type Story = StoryObj<typeof meta>;
const item = (label: string) => ({ id: label, content: createElement(Text<'div'>, { as: 'div', style: { padding: 16 }, children: label }) });
export const Results: Story = { args: { sections: [{ id: 'local', title: 'Chats', items: [item('Alex Morgan'), item('Design team')] }, { id: 'global', title: 'People', items: [item('Alexa Wilson')] }] } };
export const Loading: Story = { args: { statuses: [{ id: 'loading', message: 'Searching…' }] } };
export const TooShort: Story = { args: { statuses: [{ id: 'short', message: 'Enter at least 3 characters.' }] } };
export const Empty: Story = { args: { statuses: [{ id: 'empty', message: 'Nothing found' }] } };
export const Error: Story = { args: { statuses: [{ id: 'error', message: 'Search is unavailable. Try again later.', alert: true }] } };
export const ResultsWithError: Story = { args: { statuses: [{ id: 'error', message: 'Could not load global results.', alert: true }], sections: [{ id: 'local', title: 'Chats', items: [item('Alex Morgan')] }] } };
