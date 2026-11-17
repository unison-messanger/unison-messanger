import { apiRequest } from '@/shared/api';
import type { BottomSheetItem, BottomSheetResponse } from '../model/types';

function isBottomSheetItem(value: unknown): value is BottomSheetItem {
    if (!value || typeof value !== 'object') {
        return false;
    }

    const item = value as Partial<BottomSheetItem>;
    return Boolean(
        item.link &&
            item.label?.value &&
            item.image?.light &&
            item.image?.dark,
    );
}

export async function getBottomSheet(locale: string, signal: AbortSignal): Promise<BottomSheetResponse> {
    const query = new URLSearchParams({ locale });
    const response = await apiRequest<{ items?: unknown[] }>(`/bdui/bottom-sheet?${query}`, { signal });

    return {
        items: (response.items ?? []).filter(isBottomSheetItem),
    };
}
