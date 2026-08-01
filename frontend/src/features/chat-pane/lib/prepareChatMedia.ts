const MAX_IMAGE_EDGE = 1600;
const JPEG_QUALITY = 0.82;

export type PreparedChatMedia = {
    file: File;
    kind: 'image' | 'video';
    width?: number;
    height?: number;
    durationMs?: number;
};

export async function preparePhotoOrVideo(file: File): Promise<PreparedChatMedia> {
    if (file.type.startsWith('image/')) {
        return compressImage(file);
    }
    if (file.type.startsWith('video/')) {
        return prepareVideo(file);
    }
    throw new Error('Unsupported media type');
}

async function compressImage(file: File): Promise<PreparedChatMedia> {
    if (file.type === 'image/gif') {
        const dimensions = await readImageDimensions(file);
        return {
            file,
            kind: 'image',
            width: dimensions.width,
            height: dimensions.height,
        };
    }

    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
        bitmap.close();
        throw new Error('Canvas is not available');
    }
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
            (value) => {
                if (!value) {
                    reject(new Error('Failed to compress image'));
                    return;
                }
                resolve(value);
            },
            'image/jpeg',
            JPEG_QUALITY,
        );
    });

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return {
        file: new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }),
        kind: 'image',
        width,
        height,
    };
}

async function prepareVideo(file: File): Promise<PreparedChatMedia> {
    const meta = await readVideoMeta(file);
    return {
        file,
        kind: 'video',
        width: meta.width,
        height: meta.height,
        durationMs: meta.durationMs,
    };
}

function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
    return createImageBitmap(file).then((bitmap) => {
        const size = { width: bitmap.width, height: bitmap.height };
        bitmap.close();
        return size;
    });
}

function readVideoMeta(
    file: File,
): Promise<{ width?: number; height?: number; durationMs?: number }> {
    return new Promise((resolve) => {
        const url = URL.createObjectURL(file);
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.onloadedmetadata = () => {
            const durationMs =
                Number.isFinite(video.duration) && video.duration > 0
                    ? Math.round(video.duration * 1000)
                    : undefined;
            resolve({
                width: video.videoWidth || undefined,
                height: video.videoHeight || undefined,
                durationMs,
            });
            URL.revokeObjectURL(url);
        };
        video.onerror = () => {
            URL.revokeObjectURL(url);
            resolve({});
        };
        video.src = url;
    });
}
