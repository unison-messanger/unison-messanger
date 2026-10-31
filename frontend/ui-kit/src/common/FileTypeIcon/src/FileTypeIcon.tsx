import {
    getFileExtension,
    getFileTypeColor,
    getFileTypeLabel,
} from './getFileTypeMeta';
import styles from './FileTypeIcon.module.css';
import { type FC } from 'react';
import { Text } from '../../Text/src';

export interface FileTypeIconProps {
    fileName?: string | null;
    mimeType?: string | null;
    className?: string;
    title?: string;
}

export const FileTypeIcon: FC<FileTypeIconProps> = ({
    fileName,
    mimeType,
    className,
    title,
}) => {
    const extension = getFileExtension(fileName, mimeType);
    const color = getFileTypeColor(extension);
    const label = getFileTypeLabel(extension);
    const labelFontSize = label.length > 3 ? 8 : 9;

    return (
        <svg
            className={[styles.icon, className].filter(Boolean).join(' ')}
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 40 48"
            width="36"
            height="44"
            aria-hidden={title ? undefined : true}
            role={title ? 'img' : undefined}
        >
            {title ? <Text as="title">{title}</Text> : null}
            <path
                fill={color}
                d="M24 0H6C3.79 0 2 1.79 2 4v40c0 2.21 1.79 4 4 4h28c2.21 0 4-1.79 4-4V14L24 0Z"
            />
            <path
                fill="rgba(0,0,0,0.22)"
                d="M24 0v10c0 2.21 1.79 4 4 4h10L24 0Z"
            />
            <Text
                as="text"
                className={styles.label}
                x="20"
                y="32"
                style={{ fontSize: labelFontSize }}
            >
                {label}
            </Text>
        </svg>
    );
}
