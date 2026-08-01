const MIME_TO_EXT: Record<string, string> = {
    'application/pdf': 'pdf',
    'application/msword': 'doc',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/vnd.ms-excel': 'xls',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'application/vnd.ms-powerpoint': 'ppt',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation':
        'pptx',
    'text/plain': 'txt',
    'text/csv': 'csv',
    'text/markdown': 'md',
    'application/json': 'json',
    'application/xml': 'xml',
    'text/xml': 'xml',
    'application/zip': 'zip',
    'application/x-zip-compressed': 'zip',
    'application/x-rar-compressed': 'rar',
    'application/vnd.rar': 'rar',
    'application/x-7z-compressed': '7z',
    'application/gzip': 'gz',
    'application/x-tar': 'tar',
    'audio/mpeg': 'mp3',
    'audio/mp4': 'm4a',
    'audio/wav': 'wav',
    'audio/ogg': 'ogg',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/svg+xml': 'svg',
};

/** Brand-like colors for common document families. */
const EXT_COLORS: Record<string, string> = {
    pdf: '#E5252A',
    doc: '#2B579A',
    docx: '#2B579A',
    odt: '#2B579A',
    rtf: '#2B579A',
    xls: '#1D6F42',
    xlsx: '#1D6F42',
    csv: '#1D6F42',
    ods: '#1D6F42',
    ppt: '#C43E1C',
    pptx: '#C43E1C',
    odp: '#C43E1C',
    txt: '#6B7280',
    md: '#6B7280',
    log: '#6B7280',
    json: '#CA8A04',
    xml: '#CA8A04',
    yaml: '#CA8A04',
    yml: '#CA8A04',
    zip: '#B45309',
    rar: '#B45309',
    '7z': '#B45309',
    gz: '#B45309',
    tar: '#B45309',
    mp3: '#7C3AED',
    m4a: '#7C3AED',
    wav: '#7C3AED',
    ogg: '#7C3AED',
    flac: '#7C3AED',
    mp4: '#0E7490',
    mov: '#0E7490',
    webm: '#0E7490',
    avi: '#0E7490',
    mkv: '#0E7490',
    jpg: '#DB2777',
    jpeg: '#DB2777',
    png: '#DB2777',
    gif: '#DB2777',
    webp: '#DB2777',
    svg: '#DB2777',
    heic: '#DB2777',
};

const DEFAULT_COLOR = '#64748B';

export function getFileExtension(
    fileName?: string | null,
    mimeType?: string | null,
): string {
    if (fileName) {
        const base = fileName.split(/[/\\]/).pop() ?? fileName;
        const dot = base.lastIndexOf('.');
        if (dot > 0 && dot < base.length - 1) {
            return base.slice(dot + 1).toLowerCase();
        }
    }

    if (mimeType) {
        const normalized = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
        if (MIME_TO_EXT[normalized]) {
            return MIME_TO_EXT[normalized];
        }
        const subtype = normalized.split('/')[1];
        if (subtype && /^[a-z0-9+]{1,8}$/i.test(subtype)) {
            return subtype.replace('+', '').toLowerCase();
        }
    }

    return 'file';
}

export function getFileTypeColor(extension: string): string {
    return EXT_COLORS[extension.toLowerCase()] ?? DEFAULT_COLOR;
}

export function getFileTypeLabel(extension: string): string {
    const ext = extension.toLowerCase();
    if (ext === 'file' || !ext) {
        return 'FILE';
    }
    return ext.slice(0, 4).toUpperCase();
}
