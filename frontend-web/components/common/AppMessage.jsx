'use client';

import React from 'react';
import { toast } from 'react-toastify';

// --- INLINE SVG COMPONENTS ---
const IconInfo = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>
    </svg>
);

const IconAlert = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>
    </svg>
);

const IconSuccess = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
    </svg>
);

const variants = {
    info: {
        role: 'status',
        icon: IconInfo,
        style: 'border-[var(--info-border)] bg-[var(--info-surface)] text-[var(--info)]',
    },
    warning: {
        role: 'alert',
        icon: IconAlert,
        style: 'border-[var(--danger-hover)] bg-[var(--danger)] text-[var(--accent-contrast)]',
    },
    success: {
        role: 'status',
        icon: IconSuccess,
        style: 'border-[var(--success-border)] bg-[var(--success-surface)] text-[var(--success)]',
    },
};

export default function AppMessage({ variant = 'info', children, className = '', compact = false, role }) {
    const messageVariant = variants[variant] || variants.info;
    const Icon = messageVariant.icon;

    return (
        <div
            role={role || messageVariant.role}
            aria-live={messageVariant.role === 'alert' ? 'assertive' : 'polite'}
            style={variant === 'warning' ? {
                color: 'var(--accent-contrast)',
                backgroundColor: 'var(--danger)',
                borderColor: 'var(--danger-hover)',
                opacity: 1,
            } : undefined}
            className={`flex items-center gap-3 rounded-[var(--radius-md)] border ${compact ? 'min-h-12 w-full px-4 py-2.5 text-sm' : 'px-4 py-3 text-sm'} font-semibold shadow-sm ${messageVariant.style} ${className}`}
        >
            <Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
            <div className="min-w-0 flex-1">{children}</div>
        </div>
    );
}

function createToast(variant, message, options = {}) {
    if (typeof message !== 'string' && typeof message !== 'number') {
        return toast[variant === 'warning' ? 'error' : variant](message, options);
    }

    const { className, bodyClassName, icon, theme, ...toastOptions } = options;
    const autoClose = toastOptions.autoClose ?? (variant === 'warning' ? 7000 : 4000);
    return toast[variant === 'warning' ? 'error' : variant](
        <AppMessage variant={variant} compact>
            {message}
        </AppMessage>,
        {
            ...toastOptions,
            autoClose,
            theme: theme || (
                typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark'
                    ? 'dark'
                    : 'light'
            ),
            icon: icon ?? false,
            className: `${className || ''} !w-[min(22rem,calc(100vw-2rem))] !overflow-hidden !rounded-2xl !bg-transparent !p-0 !shadow-none`,
            bodyClassName: `${bodyClassName || ''} !m-0 !w-full !min-w-0 !p-0`,
        }
    );
}

export const appToast = {
    info: (message, options) => createToast('info', message, options),
    warning: (message, options) => createToast('warning', message, options),
    error: (message, options) => createToast('warning', message, options),
    success: (message, options = {}) => toast.success(message, options),
};
