const MIME_EXTENSION: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
};

export function dataUrlToFile(dataUrl: string, basename = 'avatar'): File {
    const [header, data] = dataUrl.split(',');
    const mimeMatch = header?.match(/data:(.*?);/);
    const mime = mimeMatch?.[1] ?? 'image/png';
    const binary = atob(data ?? '');
    const bytes = new Uint8Array(binary.length);

    for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
    }

    const extension = MIME_EXTENSION[mime] ?? '.png';

    return new File([bytes], `${basename}${extension}`, { type: mime });
}
