import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let cache: typeof import('./bottomSheetIconCache');

beforeEach(async () => {
    vi.resetModules();
    cache = await import('./bottomSheetIconCache');
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('bottom sheet icon cache', () => {
    const source = 'https://media.example.test/files/bdui/bottom-sheet/chats-light.svg';

    it('shares an in-flight request between consumers of the same icon', async () => {
        let resolveResponse!: (response: Response) => void;
        const fetchMock = vi.fn(() => new Promise<Response>((resolve) => {
            resolveResponse = resolve;
        }));
        vi.stubGlobal('fetch', fetchMock);
        const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:chats');

        const first = cache.loadBottomSheetIcon(source);
        const second = cache.loadBottomSheetIcon(source);

        expect(second).toBe(first);
        expect(fetchMock).toHaveBeenCalledExactlyOnceWith(source);
        expect(cache.getBottomSheetIconUrl(source)).toBeUndefined();

        const blob = new Blob(['<svg />'], { type: 'image/svg+xml' });
        resolveResponse(new Response(blob));

        expect(await Promise.all([first, second])).toEqual(['blob:chats', 'blob:chats']);
        expect(createObjectURL).toHaveBeenCalledTimes(1);
        expect(createObjectURL.mock.calls[0][0]).toHaveProperty('type', 'image/svg+xml');
    });

    it('reuses the loaded URL on subsequent renders and navigation remounts', async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response('<svg />'));
        vi.stubGlobal('fetch', fetchMock);
        const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:chats');

        await cache.loadBottomSheetIcon(source);
        expect(cache.getBottomSheetIconUrl(source)).toBe('blob:chats');

        for (let navigation = 0; navigation < 10; navigation += 1) {
            expect(await cache.loadBottomSheetIcon(source)).toBe('blob:chats');
        }

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(createObjectURL).toHaveBeenCalledTimes(1);
    });

    it('loads a changed backend URL while preserving the existing icon', async () => {
        const fetchMock = vi.fn().mockImplementation(async () => new Response('<svg />'));
        vi.stubGlobal('fetch', fetchMock);
        vi.spyOn(URL, 'createObjectURL')
            .mockReturnValueOnce('blob:light')
            .mockReturnValueOnce('blob:dark');
        const darkSource = source.replace('-light.svg', '-dark.svg');

        expect(await cache.loadBottomSheetIcon(source)).toBe('blob:light');
        expect(await cache.loadBottomSheetIcon(darkSource)).toBe('blob:dark');

        expect(cache.getBottomSheetIconUrl(source)).toBe('blob:light');
        expect(cache.getBottomSheetIconUrl(darkSource)).toBe('blob:dark');
        expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([source, darkSource]);
    });

    it.each(['http', 'network', 'body'])('allows a retry after a %s failure', async (failure) => {
        const fetchMock = vi.fn().mockResolvedValue(new Response('<svg />'));
        if (failure === 'http') {
            fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }));
        } else if (failure === 'network') {
            fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
        } else {
            fetchMock.mockResolvedValueOnce({
                ok: true,
                blob: () => Promise.reject(new TypeError('Failed to read response')),
            });
        }
        vi.stubGlobal('fetch', fetchMock);
        const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:retry');

        await expect(cache.loadBottomSheetIcon(source)).rejects.toThrow();
        expect(cache.getBottomSheetIconUrl(source)).toBeUndefined();
        expect(createObjectURL).not.toHaveBeenCalled();

        expect(await cache.loadBottomSheetIcon(source)).toBe('blob:retry');
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(cache.getBottomSheetIconUrl(source)).toBe('blob:retry');
    });
});
