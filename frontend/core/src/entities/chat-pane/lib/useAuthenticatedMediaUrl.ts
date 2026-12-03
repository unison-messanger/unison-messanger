import { useEffect, useState } from 'react';
import type { FileEncryption } from '@/entities/message/lib/encryptionProtocol';
import { fetchAttachmentBlob } from '@/entities/message/api/fetchAttachment';

export function useAuthenticatedMediaUrl(
    roomId: string,
    attachmentId: string | undefined,
    encryption?: FileEncryption,
    mimeType?: string,
): string | null {
    const [url, setUrl] = useState<string | null>(null);

    const key = encryption?.key;
    const iv = encryption?.iv;

    useEffect(() => {
        setUrl(null);
        if (!attachmentId) return;

        let cancelled = false;
        let objectUrl: string | null = null;

        void fetchAttachmentBlob(roomId, attachmentId, false, key && iv ? { key, iv } : undefined, mimeType)
            .then((blob) => {
                if (cancelled) {
                    return;
                }
                objectUrl = URL.createObjectURL(blob);
                setUrl(objectUrl);
            })
            .catch(() => {
                if (!cancelled) {
                    setUrl(null);
                }
            });

        return () => {
            cancelled = true;
            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
            }
        };
    }, [roomId, attachmentId, key, iv, mimeType]);

    return url;
}
