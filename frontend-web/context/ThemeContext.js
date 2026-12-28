'use client';

import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';

const ThemeContext = createContext();
const listeners = new Set();
let transientTheme = null;

function subscribeToTheme(listener) {
    listeners.add(listener);
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    const handleStorage = (event) => {
        if (event.key === 'jbook-theme') transientTheme = null;
        listener();
    };
    systemTheme.addEventListener('change', listener);
    window.addEventListener('storage', handleStorage);

    return () => {
        listeners.delete(listener);
        systemTheme.removeEventListener('change', listener);
        window.removeEventListener('storage', handleStorage);
    };
}

function getThemeSnapshot() {
    try {
        const savedTheme = localStorage.getItem('jbook-theme');
        if (savedTheme === 'dark' || savedTheme === 'light') return savedTheme;
    } catch {
        // Use the system preference when browser storage is unavailable.
    }

    if (transientTheme) return transientTheme;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getServerThemeSnapshot() {
    return 'light';
}

export function ThemeProvider({ children }) {
    const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, getServerThemeSnapshot);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        document.documentElement.dataset.theme = theme;
        document.documentElement.classList.toggle('dark', theme === 'dark');
        const frame = requestAnimationFrame(() => setMounted(true));

        // Remove preload class to re-enable transitions after initial render completes
        const timeout = setTimeout(() => {
            document.documentElement.classList.remove('preload');
        }, 50);

        return () => {
            cancelAnimationFrame(frame);
            clearTimeout(timeout);
        };
    }, [theme]);

    const toggleTheme = () => {
        const nextTheme = theme === 'dark' ? 'light' : 'dark';
        try {
            localStorage.setItem('jbook-theme', nextTheme);
            transientTheme = null;
        } catch {
            // The current page can still switch themes without persistent storage.
            transientTheme = nextTheme;
        }
        document.documentElement.classList.add('theme-transition');
        window.setTimeout(() => {
            document.documentElement.classList.remove('theme-transition');
        }, 220);
        listeners.forEach((listener) => listener());
    };

    return (
        <ThemeContext.Provider value={{ theme, toggleTheme, mounted }}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    return useContext(ThemeContext);
}
