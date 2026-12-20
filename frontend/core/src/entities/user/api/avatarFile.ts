const maxAvatarBytes = 32 * 1024 * 1024;
const mimeByExtension = new Map([
    ['jpg', 'image/jpeg'],
    ['jpeg', 'image/jpeg'],
    ['png', 'image/png'],
    ['webp', 'image/webp'],
    ['gif', 'image/gif'],
]);

export function isValidAvatar(file: File): boolean {
    const extension = file.name.match(/.+\.([^.]+)$/)?.[1].toLowerCase();
    return !!extension && mimeByExtension.get(extension) === file.type && file.size > 0 && file.size <= maxAvatarBytes;
}

export function appendAvatar(body: FormData, file: File): void {
    if (!isValidAvatar(file)) {
        throw new Error('Expected a JPEG, PNG, GIF or WebP avatar up to 32 MiB');
    }
    body.append('file', file);
}
