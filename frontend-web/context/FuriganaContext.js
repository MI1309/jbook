'use client';

import { createContext, useContext, useEffect, useState } from 'react';

const FuriganaContext = createContext({
    showFurigana: true,
    toggleFurigana: () => {},
    setShowFurigana: () => {},
    mounted: false,
});

const STORAGE_KEY = 'jbook-show-furigana';

export function FuriganaProvider({ children }) {
    const [showFurigana, setShowFuriganaState] = useState(true);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved !== null) {
                const isEnabled = saved !== 'false';
                setShowFuriganaState(isEnabled);
                if (!isEnabled) {
                    document.documentElement.classList.add('hide-furigana');
                } else {
                    document.documentElement.classList.remove('hide-furigana');
                }
            } else {
                // Default is true (show furigana)
                document.documentElement.classList.remove('hide-furigana');
            }
        } catch (e) {
            console.error('Failed to read furigana preference:', e);
        }
        setMounted(true);
    }, []);

    const setShowFurigana = (value) => {
        const nextValue = Boolean(value);
        setShowFuriganaState(nextValue);
        try {
            localStorage.setItem(STORAGE_KEY, String(nextValue));
            if (!nextValue) {
                document.documentElement.classList.add('hide-furigana');
            } else {
                document.documentElement.classList.remove('hide-furigana');
            }
        } catch (e) {
            console.error('Failed to save furigana preference:', e);
        }
    };

    const toggleFurigana = () => {
        setShowFurigana(!showFurigana);
    };

    return (
        <FuriganaContext.Provider value={{ showFurigana, toggleFurigana, setShowFurigana, mounted }}>
            {children}
        </FuriganaContext.Provider>
    );
}

export function useFurigana() {
    const context = useContext(FuriganaContext);
    if (!context) {
        throw new Error('useFurigana must be used within a FuriganaProvider');
    }
    return context;
}
