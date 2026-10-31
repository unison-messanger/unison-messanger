import { createElement, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Button } from '../../Button/src';
import { FileAccept, FileUploader, PhotoOrVideoAccept } from '../src';
import { FileTypeIcon } from '../../FileTypeIcon/src';
import { Paperclip } from '../../Paperclip/src';
import { Text } from '../../Text/src';

const meta = {
    title: 'Media/FileUploader',
    component: FileUploader,
    args: {
        accept: FileAccept,
        children: createElement(Button, {
            variant: 'secondary',
            children: [
                createElement(Paperclip, {
                    key: 'child-0',
                    width: 20,
                    height: 20
                }),
                createElement(Text, { key: 'label', children: ' Attach files' }),
            ]
        }),
        multiple: true,
        onChange: fn()
    },
    render: function Render(args) {
        const [files, setFiles] = useState<File[]>([]);
        return createElement('div', {
            className: 'sb-stack',
            children: [
                createElement(FileUploader, {
                    key: 'child-0',
                    ...args,
                    onChange: selectedFiles => {
                        setFiles(Array.from(selectedFiles));
                        args.onChange?.(selectedFiles);
                    }
                }),
                createElement(Text<'p'>, {
                    as: 'p',
                    key: 'child-1',
                    className: 'sb-caption',
                    children: 'Choose files to preview their names and types.'
                }),
                createElement('div', {
                    key: 'child-2',
                    className: 'sb-stack',
                    'aria-live': 'polite',
                    children: files.map((file, index) => createElement('div', {
                        className: 'sb-row',
                        key: `${file.name}-${index}`,
                        children: [
                            createElement(FileTypeIcon, {
                                key: 'child-0',
                                fileName: file.name,
                                mimeType: file.type,
                                title: file.name
                            }),
                            createElement(Text, {
                                key: 'child-1',
                                children: [file.name, ' (', Math.ceil(file.size / 1024), ' KB)']
                            }),
                        ]
                    }))
                }),
            ]
        });
    }
} satisfies Meta<typeof FileUploader>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Documents: Story = {};

export const PhotosAndVideos: Story = {
    args: {
        accept: PhotoOrVideoAccept,
        children: createElement(Button, {
            variant: 'secondary',
            children: 'Choose photos or videos'
        })
    }
};

export const SingleFile: Story = {
    args: {
        multiple: false
    }
};
