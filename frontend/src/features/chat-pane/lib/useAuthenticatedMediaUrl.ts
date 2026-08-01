'use client';

import { useEffect, useState } from 'react';
import { fetchAttachmentBlob } from '@/entities/message/api/fetchAttachment';

export function useAuthenticatedMediaUrl(
    roomId: string,
    attachmentId: string | undefined,
): string | null {
    const [url, setUrl] = useState<string | null>(null);

    useEffect(() => {
        if (!attachmentId) {
            setUrl(null);
            return;
        }

        let cancelled = false;
        let objectUrl: string | null = null;

        void fetchAttachmentBlob(roomId, attachmentId)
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
    }, [roomId, attachmentId]);

    return url;
}
