import { expect, it, vi } from 'vitest';
import { apiRequest } from '@/shared/api';
import { getBottomSheet } from './getBottomSheet';

vi.mock('@/shared/api', () => ({ apiRequest: vi.fn() }));

it('keeps supported navigation in the published order and rejects stale or malformed items', async () => {
    const item = (link: string) => ({
        link, label: { value: link, color: { light: 'black', dark: 'white' } },
        image: { light: '/light.svg', dark: '/dark.svg' },
    });
    vi.mocked(apiRequest).mockResolvedValueOnce({
        items: [item('/contacts'), item('/calls'), null, item('/'), { link: '/settings' },
            item('https://example.test/'), item('/settings')],
    });
    const signal = new AbortController().signal;
    await expect(getBottomSheet('ru', signal)).resolves.toEqual({
        items: [item('/contacts'), item('/'), item('/settings')],
    });
    expect(apiRequest).toHaveBeenCalledWith('/bdui/bottom-sheet?locale=ru', { signal });
});
