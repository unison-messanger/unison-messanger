import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from '@/shared/i18n';
import { getBottomSheet } from '../api';
import { getBottomSheetIconUrl, loadBottomSheetIcon } from '../lib/bottomSheetIconCache';
import type { BottomSheetItem } from './types';

export function useBottomSheet(): BottomSheetItem[] {
    const { locale } = useTranslation();
    const [items, setItems] = useState<BottomSheetItem[]>([]);
    const [iconUrls, setIconUrls] = useState<Record<string, string>>({});

    useEffect(() => {
        const request = new AbortController();

        void getBottomSheet(locale, request.signal)
            .then((response) => {
                if (!request.signal.aborted) {
                    setItems(response.items);
                }
            })
            .catch(() => {
                // Keep the last published navigation if loading another locale fails.
            });

        return () => request.abort();
    }, [locale]);

    useEffect(() => {
        let active = true;
        const sources = new Set(items.flatMap((item) => [item.image.light, item.image.dark]));

        for (const source of sources) {
            void loadBottomSheetIcon(source)
                .catch(() => source)
                .then((url) => {
                    if (active) {
                        setIconUrls((current) => ({ ...current, [source]: url }));
                    }
                });
        }

        return () => {
            active = false;
        };
    }, [items]);

    return useMemo(() => items.map((item) => ({
        ...item,
        image: {
            light: iconUrls[item.image.light] ?? getBottomSheetIconUrl(item.image.light) ?? '',
            dark: iconUrls[item.image.dark] ?? getBottomSheetIconUrl(item.image.dark) ?? '',
        },
    })), [items, iconUrls]);
}
