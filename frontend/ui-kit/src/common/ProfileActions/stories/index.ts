import type { Meta, StoryObj } from '@storybook/react-vite';
import { ProfileActions } from '../src';
const meta = { title: 'Profile/ProfileActions', component: ProfileActions, args: { label: 'Contact actions', actions: [{ id: 'message', label: 'Написать', onClick: () => {} }, { id: 'contact', label: 'В контакты', onClick: () => {} }, { id: 'search', label: 'Поиск', onClick: () => {} }, { id: 'more', label: 'Ещё', onClick: () => {} }] } } satisfies Meta<typeof ProfileActions>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Pending: Story = { args: { actions: [{ id: 'contact', label: 'В контакты', disabled: true, onClick: () => {} }] } };
