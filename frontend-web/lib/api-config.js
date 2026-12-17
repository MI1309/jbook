const getBaseUrl = () => {
    if (typeof window === 'undefined') {
        return (process.env.INTERNAL_API_URL || process.env.API_PROXY_TARGET || 'https://japan.pythonanywhere.com/api').replace(/\/$/, '');
    }
    return (process.env.NEXT_PUBLIC_API_URL || 'https://japan.pythonanywhere.com/api').replace(/\/$/, '');
};

export const API_URL = getBaseUrl();
