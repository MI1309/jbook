'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CircleHelp, X } from 'lucide-react';

export default function ContextualHelp({ title, children, label, align = 'start' }) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef(null);
    const buttonRef = useRef(null);
    const panelId = useId();

    useEffect(() => {
        if (!open) return undefined;

        const handlePointerDown = (event) => {
            if (!rootRef.current?.contains(event.target)) setOpen(false);
        };
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                setOpen(false);
                buttonRef.current?.focus();
            }
        };

        document.addEventListener('pointerdown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [open]);

    return (
        <span className="contextual-help" ref={rootRef}>
            <button
                ref={buttonRef}
                type="button"
                className="contextual-help-trigger"
                aria-label={label || `Penjelasan ${title}`}
                aria-expanded={open}
                aria-controls={open ? panelId : undefined}
                onClick={() => setOpen((current) => !current)}
            >
                <CircleHelp aria-hidden="true" />
            </button>
            {open && (
                <span
                    id={panelId}
                    role="dialog"
                    aria-label={title}
                    className={`contextual-help-panel contextual-help-panel-${align}`}
                >
                    <span className="contextual-help-heading">
                        <strong>{title}</strong>
                        <button
                            type="button"
                            className="contextual-help-close"
                            aria-label="Tutup penjelasan"
                            onClick={() => {
                                setOpen(false);
                                buttonRef.current?.focus();
                            }}
                        >
                            <X aria-hidden="true" />
                        </button>
                    </span>
                    <span className="contextual-help-copy">{children}</span>
                </span>
            )}
        </span>
    );
}
