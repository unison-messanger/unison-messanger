import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { MessageAttachment } from '../src';

const meta = {
    title: 'Chat/MessageAttachment',
    component: MessageAttachment,
    args: { kind: 'file', fileName: 'project-notes.pdf', secondaryText: '128 KB · Download', onDownload: fn() },
    decorators: [Story => createElement('div', { style: { width: '100%', maxWidth: 760 }, children: createElement(Story) })],
} satisfies Meta<typeof MessageAttachment>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Image: Story = { args: { kind: 'image', src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='360' height='240'%3E%3Crect width='360' height='240' fill='%2399c9bc'/%3E%3Cpath d='M0 240 130 60 260 240M130 240 270 80 360 240' fill='%23477e75'/%3E%3C/svg%3E", fileName: 'Mountain landscape' } };
export const LoadingImage: Story = { args: { kind: 'image', src: null } };
export const LoadingVideo: Story = { args: { kind: 'video', src: null } };
export const Video: Story = { args: { kind: 'video', src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4', fileName: 'Flower in the wind' } };
export const LongFileName: Story = { args: { fileName: 'Annual-project-report-with-a-very-long-name-2026.pdf' } };
export const UnknownFile: Story = { args: { fileName: 'archive.data', mimeType: 'application/octet-stream' } };
