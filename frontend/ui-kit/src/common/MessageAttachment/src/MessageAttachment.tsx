import type { FC } from 'react';
import { FileTypeIcon } from '../../FileTypeIcon/src';
import { Text } from '../../Text/src';
import styles from './MessageAttachment.module.css';

export interface MessageAttachmentProps {
    kind: 'image' | 'video' | 'file';
    src?: string | null;
    fileName?: string | null;
    mimeType?: string | null;
    secondaryText?: string;
    onDownload?: () => void;
}

export const MessageAttachment: FC<MessageAttachmentProps> = ({
    kind, src, fileName, mimeType, secondaryText, onDownload,
}) => {
    if (kind === 'file') {
        return (
            <button type="button" className={styles.fileCard} onClick={onDownload}>
                <span className={styles.fileIcon}>
                    <FileTypeIcon fileName={fileName} mimeType={mimeType} />
                </span>
                <span className={styles.fileMeta}>
                    <Text rows={1} className={styles.fileName}>{fileName}</Text>
                    <Text className={styles.fileSize}>{secondaryText}</Text>
                </span>
            </button>
        );
    }
    if (!src) return <div className={styles.mediaSkeleton} aria-busy="true" />;
    if (kind === 'video') {
        return <video className={styles.mediaVideo} src={src} controls playsInline preload="metadata" aria-label={fileName || undefined} />;
    }
    return (
        <a href={src} target="_blank" rel="noreferrer" className={styles.mediaLink}>
            <img src={src} alt={fileName ?? ''} className={styles.mediaImage} draggable={false} />
        </a>
    );
};
