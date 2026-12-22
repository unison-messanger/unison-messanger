import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { SettingsIcon, type SettingsIconName } from '../src';
const meta = { title: 'Settings/SettingsIcon', component: SettingsIcon, args: { name: 'profile' } } satisfies Meta<typeof SettingsIcon>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const All: Story = { render: () => createElement('div', { style: { display: 'flex', gap: 20 } }, ...(['profile', 'camera', 'devices', 'notifications', 'security', 'language', 'appearance', 'help'] as SettingsIconName[]).map(name => createElement(SettingsIcon, { key: name, name }))) };
