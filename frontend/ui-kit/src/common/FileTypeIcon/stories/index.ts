import { createElement } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { FileTypeIcon } from '../src';
import { Text } from '../../Text/src';

const meta = {
    title: 'Media/FileTypeIcon',
    component: FileTypeIcon,
    args: {
        fileName: 'project-brief.pdf',
        mimeType: 'application/pdf',
        title: 'PDF document'
    }
} satisfies Meta<typeof FileTypeIcon>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Pdf: Story = {};

export const MimeTypeOnly: Story = {
    args: {
        fileName: undefined,
        mimeType: 'application/zip',
        title: 'ZIP archive'
    }
};

export const FileTypes: Story = {
    render: () => createElement('div', {
        className: 'sb-grid',
        children: ['brief.pdf', 'notes.docx', 'budget.xlsx', 'slides.pptx', 'archive.zip', 'photo.png', 'video.mp4', 'song.mp3', 'source.ts', 'unknown'].map(name => createElement('div', {
            className: 'sb-sample',
            key: name,
            children: [
                createElement(FileTypeIcon, {
                    key: 'child-0',
                    fileName: name,
                    title: name
                }),
                createElement(Text, {
                    key: 'child-1',
                    className: 'sb-caption',
                    children: name
                }),
            ]
        }))
    })
};
