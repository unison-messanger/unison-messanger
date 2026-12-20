import { describe, expect, it } from 'vitest';
import { appendAvatar } from './avatarFile';

describe('avatar multipart field', () => {
    it('sends supported files using the field expected by the gateway', () => {
        const body = new FormData();
        const file = new File(['image'], 'avatar.JPG', { type: 'image/jpeg' });
        appendAvatar(body, file);
        expect(body.get('file')).toBe(file);
    });

    it.each([
        ['avatar.png', 'image/png', 0],
        ['avatar.gif', 'image/png', 1],
        ['avatar.svg', 'image/svg+xml', 1],
        ['avatar.webp', 'image/webp', 32 * 1024 * 1024 + 1],
    ])('rejects %s with type %s and size %i before upload', (name, type, size) => {
        const body = new FormData();
        const file = new File([], name, { type });
        Object.defineProperty(file, 'size', { value: size });
        expect(() => appendAvatar(body, file)).toThrow();
        expect(body.has('file')).toBe(false);
    });
});
