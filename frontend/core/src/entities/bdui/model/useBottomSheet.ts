import { useEffect, useState } from 'react';
import { getBottomSheet } from '../api';
import type { BottomSheetItem } from './types';

export function useBottomSheet(): BottomSheetItem[] {
    const [items, setItems] = useState<BottomSheetItem[]>([]);

    useEffect(() => {
        let active = true;

        void getBottomSheet()
            .then((response) => {
                if (active) {
                    setItems(response.items);
                }
            })
            .catch(() => {
                if (active) {
                    setItems([]);
                }
            });

        return () => {
            active = false;
        };
    }, []);

    return items;
}
