import type { Meta, StoryObj } from '@storybook/react-vite';
import { DeviceIcon } from '../src';
const meta = { title: 'Settings/DeviceIcon', component: DeviceIcon, args: { kind: 'desktop' } } satisfies Meta<typeof DeviceIcon>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Desktop: Story = {};
export const Phone: Story = { args: { kind: 'phone' } };
export const Tablet: Story = { args: { kind: 'tablet' } };
export const Browser: Story = { args: { kind: 'browser' } };
