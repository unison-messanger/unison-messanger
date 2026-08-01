import { getAccessToken } from '@/shared/auth/accessToken';
import { getChatApiBaseUrl } from '@/shared/config';

export async function fetchAttachmentBlob(
    roomId: string,
    attachmentId: string,
    download = false,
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
    return response.blob();
}

export async function downloadAttachmentFile(
    roomId: string,
    attachmentId: string,
    fileName: string,
): Promise<void> {
    const blob = await fetchAttachmentBlob(roomId, attachmentId, true);
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName || 'file';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
}
