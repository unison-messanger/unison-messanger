import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ProfileMediaItem } from '../src';
const meta = { title: 'Profile/ProfileMediaItem', component: ProfileMediaItem, args: { kind: 'image', src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='500' height='600'%3E%3Cdefs%3E%3ClinearGradient id='g' x2='1' y2='1'%3E%3Cstop stop-color='%234a829e'/%3E%3Cstop offset='1' stop-color='%231c293b'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath fill='url(%23g)' d='M0 0h500v600H0z'/%3E%3Ccircle cx='250' cy='220' r='85' fill='%23c5c6cf'/%3E%3Cpath d='M80 560a170 190 0 0 1 340 0' fill='%23c5c6cf'/%3E%3C/svg%3E", fileName: 'Avatar.jpg', detail: '1.2 MB · 20 Dec 2026', onOpen: () => {} }, decorators: [Story => createElement('div', { style: { width: 300, height: 160 } }, createElement(Story))] } satisfies Meta<typeof ProfileMediaItem>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Image: Story = {};
export const File: Story = { args: { kind: 'file', fileName: 'Project.pdf', mimeType: 'application/pdf' } };
export const UnavailablePreview: Story = { args: { src: undefined } };
