import type { Meta, StoryObj } from '@storybook/react-vite';
import { ProfileDetails } from '../src';
const meta = { title: 'Profile/ProfileDetails', component: ProfileDetails, args: { items: [{ label: 'Имя пользователя', value: '@alex', onCopy: () => {}, copyLabel: 'Copy username' }, { label: 'О себе', value: 'Designing thoughtful conversations.' }] } } satisfies Meta<typeof ProfileDetails>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const LongBiography: Story = { args: { items: [{ label: 'О себе', value: 'Длинное описание профиля. '.repeat(30) }] } };
