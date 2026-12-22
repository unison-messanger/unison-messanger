import { useEffect, useState } from 'react';
import { applyThemePreference, readThemePreference, THEME_STORAGE_KEY, type ThemePreference } from '@/shared/lib/appearance';

export function useAppearance() {
    const [theme, setTheme] = useState(readThemePreference);
    useEffect(() => {
        const sync = (event: StorageEvent) => {
            if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
            const next = readThemePreference();
            applyThemePreference(next);
            setTheme(next);
        };
        window.addEventListener('storage', sync);
        return () => window.removeEventListener('storage', sync);
    }, []);
    return { theme, onThemeChange: (next: ThemePreference) => {
        localStorage.setItem(THEME_STORAGE_KEY, next);
        applyThemePreference(next);
        setTheme(next);
    } };
}
