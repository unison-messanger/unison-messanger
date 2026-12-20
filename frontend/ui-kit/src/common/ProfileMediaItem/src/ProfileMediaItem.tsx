import { FileTypeIcon } from '../../FileTypeIcon/src';
import { Text } from '../../Text/src';
import styles from './ProfileMediaItem.module.css';

export interface ProfileMediaItemProps {
    kind: 'image' | 'video' | 'file';
    src?: string | null;
    fileName: string;
    mimeType?: string;
    detail: string;
    badge?: string;
    onOpen: () => void;
}

export function ProfileMediaItem({ kind, src, fileName, mimeType, detail, badge, onOpen }: ProfileMediaItemProps) {
    return <button type="button" className={kind === 'file' ? styles.file : styles.media} onClick={onOpen} aria-label={`${fileName}. ${detail}`}>
        {kind === 'file' ? <>
            <FileTypeIcon fileName={fileName} mimeType={mimeType} />
            <span className={styles.meta}><Text rows={1} className={styles.name}>{fileName}</Text><Text className={styles.detail}>{detail}</Text></span>
        </> : <>
            {src ? kind === 'video' ? <video src={src} muted playsInline preload="metadata" /> : <img src={src} alt="" loading="lazy" /> : <FileTypeIcon fileName={fileName} mimeType={mimeType} />}
            {kind === 'video' && badge ? <Text className={styles.badge}>{badge}</Text> : null}
        </>}
    </button>;
}
