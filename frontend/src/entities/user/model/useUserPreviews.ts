'use client';

import { useEffect, useMemo, useState } from 'react';
import {
    getCachedUserPreview,
    resolveUserPreview,
    seedUserPreviews,
    type UserPreview,
} from './userPreview';

export function useUserPreviews(
    userIds: string[],
    seed: UserPreview[] = [],
): Record<string, UserPreview> {
    const uniqueIds = useMemo(
        () => [...new Set(userIds.filter(Boolean))].sort(),
        [userIds],
    );
    const seedKey = useMemo(
        () =>
            seed
                .map((item) => `${item.id}\0${item.name}\0${item.avatarUrl ?? ''}`)
                .sort()
                .join('\n'),
        [seed],
    );
    const [previews, setPreviews] = useState<Record<string, UserPreview>>({});

    useEffect(() => {
        if (seed.length > 0) {
            seedUserPreviews(seed);
        }

        const initial: Record<string, UserPreview> = {};
        const missing: string[] = [];

        for (const userId of uniqueIds) {
            const fromSeed = seed.find((item) => item.id === userId);
            const cached = fromSeed ?? getCachedUserPreview(userId);
            if (cached) {
                initial[userId] = cached;
            } else {
                missing.push(userId);
            }
        }

        setPreviews(initial);

        if (missing.length === 0) {
            return;
        }

        let cancelled = false;
        void Promise.all(missing.map((userId) => resolveUserPreview(userId))).then(
            (resolved) => {
                if (cancelled) {
                    return;
                }
                setPreviews((prev) => {
                    const merged = { ...prev };
                    for (const preview of resolved) {
                        merged[preview.id] = preview;
                    }
                    return merged;
                });
            },
        );

        return () => {
            cancelled = true;
        };
        // seedKey tracks seed contents; seed itself is read inside the effect.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [uniqueIds, seedKey]);

    return previews;
}
