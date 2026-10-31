export interface LabeledOption {
    label: string;
    meta?: string;
}

export function filterByLabel<T extends LabeledOption>(items: T[], query: string): T[] {
    const normalized = query.trim().toLowerCase();

    if (!normalized) {
        return items;
    }

    return items.filter((item) => {
        const labelMatch = item.label.toLowerCase().includes(normalized);
        const metaMatch = item.meta?.toLowerCase().includes(normalized);

        return labelMatch || metaMatch;
    });
}
