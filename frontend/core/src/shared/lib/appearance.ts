export type ThemePreference = 'system' | 'light' | 'dark';
export const THEME_STORAGE_KEY = 'stream-theme';

export function readThemePreference(): ThemePreference {
    try {
        const value = localStorage.getItem(THEME_STORAGE_KEY);
        if (value === 'light' || value === 'dark') return value;
    } catch { /* The system theme still works when storage is unavailable. */ }
    return 'system';
}

export function applyThemePreference(theme: ThemePreference) {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
}
