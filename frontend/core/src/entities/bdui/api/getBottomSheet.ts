import { apiRequest } from '@/shared/api';
import type { BottomSheetItem, BottomSheetResponse } from '../model/types';

// Older layout publications can contain destinations absent from this client.
const destinations = new Set(['/', '/contacts', '/settings']);

function isBottomSheetItem(value: unknown): value is BottomSheetItem {
    if (!value || typeof value !== 'object') {
        return false;
    }

    const item = value as Partial<BottomSheetItem>;
    return typeof item.link === 'string' && destinations.has(item.link)
        && [item.label?.value, item.image?.light, item.image?.dark]
            .every(field => typeof field === 'string' && field.trim() !== '');
}

export async function getBottomSheet(locale: string, signal: AbortSignal): Promise<BottomSheetResponse> {
    const query = new URLSearchParams({ locale });
    const response = await apiRequest<{ items?: unknown[] }>(`/bdui/bottom-sheet?${query}`, { signal });

    return {
        items: Array.isArray(response.items) ? response.items.filter(isBottomSheetItem) : [],
    };
}
