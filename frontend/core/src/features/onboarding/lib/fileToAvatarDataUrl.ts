const AVATAR_SIZE = 256;

export async function fileToAvatarDataUrl(file: File): Promise<string> {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;

    const context = canvas.getContext('2d');

    if (!context) {
        bitmap.close();
        throw new Error('Canvas is not available');
    }

    const scale = Math.max(AVATAR_SIZE / bitmap.width, AVATAR_SIZE / bitmap.height);
    const drawWidth = bitmap.width * scale;
    const drawHeight = bitmap.height * scale;
    const offsetX = (AVATAR_SIZE - drawWidth) / 2;
    const offsetY = (AVATAR_SIZE - drawHeight) / 2;

    context.clearRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    context.drawImage(bitmap, offsetX, offsetY, drawWidth, drawHeight);
    bitmap.close();

    return canvas.toDataURL('image/jpeg', 0.85);
}
