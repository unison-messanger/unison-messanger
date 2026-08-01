'use client';

import { useRef, type ChangeEvent, type ReactNode } from 'react';
import styles from './FileUploader.module.css';

interface FileUploaderProps {
    accept: string;
    children: ReactNode;
    multiple?: boolean;
    onChange?: (files: FileList) => void;
}

export const FileUploader = ({
    accept,
    children,
    multiple = false,
    onChange,
}: FileUploaderProps) => {
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
        const files = event.target.files;
        if (files && files.length > 0) {
            onChange?.(files);
        }
        event.target.value = '';
    };

    return (
        <>
            <input
                ref={fileInputRef}
                type="file"
                className={styles.input}
                accept={accept}
                multiple={multiple}
                tabIndex={-1}
                aria-hidden="true"
                onChange={handleFileChange}
            />
            <span
                className={styles.contents}
                onClick={(event) => {
                    // Keep Dropdown mounted while the native file dialog is open.
                    event.preventDefault();
                    fileInputRef.current?.click();
                }}
            >
                {children}
            </span>
        </>
    );
};
