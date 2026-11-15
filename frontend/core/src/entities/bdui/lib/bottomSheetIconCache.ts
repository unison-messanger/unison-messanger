interface CachedIcon {
    url?: string;
    request: Promise<string>;
}

// Keep public navigation icons for the lifetime of the page, including remounts.
const icons = new Map<string, CachedIcon>();

export function getBottomSheetIconUrl(source: string): string | undefined {
    return icons.get(source)?.url;
}

export function loadBottomSheetIcon(source: string): Promise<string> {
    const cached = icons.get(source);
    if (cached) {
        return cached.request;
    }

    const icon: CachedIcon = {
        request: fetch(source)
            .then((response) => {
                if (!response.ok) {
                    throw new Error(`Navigation icon request failed: ${response.status}`);
                }
                return response.blob();
            })
            .then((blob) => {
                icon.url = URL.createObjectURL(blob);
                return icon.url;
            })
            .catch((error: unknown) => {
                icons.delete(source);
                throw error;
            }),
    };

    icons.set(source, icon);
    return icon.request;
}
