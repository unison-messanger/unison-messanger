import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { BrandHeader } from '../src';
import { Text } from '../../Text/src';

const meta = { title: 'Identity/BrandHeader', component: BrandHeader } satisfies Meta<typeof BrandHeader>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const CustomTitle: Story = { args: { title: 'STREAM workspace' } };
export const CustomLogo: Story = { args: { title: 'Team space', logo: createElement(Text, { style: { fontSize: 56 }, children: '✦' }) } };
