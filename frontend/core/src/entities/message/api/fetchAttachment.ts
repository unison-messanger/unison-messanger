import { decryptFile, type FileEncryption } from '../lib/encryptionProtocol';
import { getAccessToken } from 'auth/client';
import { getChatApiBaseUrl } from '@/shared/config';

export async function fetchAttachmentBlob(
    roomId: string,
    attachmentId: string,
    download = false,
    encryption?: FileEncryption,
    mimeType = 'application/octet-stream',
): Promise<Blob> {
    const token = getAccessToken();
    const query = download ? '?download=1' : '';
    const response = await fetch(
        `${getChatApiBaseUrl()}/v1/rooms/${encodeURIComponent(roomId)}/attachments/${encodeURIComponent(attachmentId)}${query}`,
        {
            headers: {
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
        },
    );
    if (!response.ok) {
        throw new Error('Failed to load attachment');
    }
    const blob = await response.blob();
    return encryption ? decryptFile(roomId, blob, encryption, mimeType) : blob;
}

export async function downloadAttachmentFile(
    roomId: string,
    attachmentId: string,
    fileName: string,
    encryption?: FileEncryption,
): Promise<void> {
    const blob = await fetchAttachmentBlob(roomId, attachmentId, true, encryption);
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName || 'file';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
}
