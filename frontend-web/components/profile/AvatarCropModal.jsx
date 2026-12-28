'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Minus, Plus, RotateCcw, X } from 'lucide-react';

const STAGE_SIZE = 300;
const OUTPUT_SIZE = 512;

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

export default function AvatarCropModal({ file, open, onCancel, onSave }) {
    const [sourceUrl, setSourceUrl] = useState('');
    const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [dragging, setDragging] = useState(false);
    const [saving, setSaving] = useState(false);
    const dragRef = useRef(null);

    useEffect(() => {
        if (!open || !file) return undefined;
        const url = URL.createObjectURL(file);
        setSourceUrl(url);
        setImageSize({ width: 0, height: 0 });
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return () => URL.revokeObjectURL(url);
    }, [file, open]);

    const baseScale = imageSize.width && imageSize.height
        ? Math.max(STAGE_SIZE / imageSize.width, STAGE_SIZE / imageSize.height)
        : 1;
    const renderedWidth = imageSize.width * baseScale * zoom;
    const renderedHeight = imageSize.height * baseScale * zoom;

    const clampPan = useCallback((nextX, nextY) => {
        const maxX = Math.max(0, (renderedWidth - STAGE_SIZE) / 2);
        const maxY = Math.max(0, (renderedHeight - STAGE_SIZE) / 2);
        return {
            x: clamp(nextX, -maxX, maxX),
            y: clamp(nextY, -maxY, maxY),
        };
    }, [renderedWidth, renderedHeight]);

    useEffect(() => setPan((current) => clampPan(current.x, current.y)), [clampPan]);

    useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (event) => {
            if (event.key === 'Escape') onCancel();
            if (event.key === 'ArrowLeft') setPan((current) => clampPan(current.x - 8, current.y));
            if (event.key === 'ArrowRight') setPan((current) => clampPan(current.x + 8, current.y));
            if (event.key === 'ArrowUp') setPan((current) => clampPan(current.x, current.y - 8));
            if (event.key === 'ArrowDown') setPan((current) => clampPan(current.x, current.y + 8));
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [open, onCancel, clampPan]);

    const handleImageLoad = (event) => setImageSize({
        width: event.currentTarget.naturalWidth,
        height: event.currentTarget.naturalHeight,
    });

    const handlePointerDown = (event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = { pointerX: event.clientX, pointerY: event.clientY, panX: pan.x, panY: pan.y };
        setDragging(true);
    };

    const handlePointerMove = (event) => {
        if (!dragRef.current) return;
        setPan(clampPan(
            dragRef.current.panX + event.clientX - dragRef.current.pointerX,
            dragRef.current.panY + event.clientY - dragRef.current.pointerY,
        ));
    };

    const handlePointerUp = () => {
        dragRef.current = null;
        setDragging(false);
    };

    const resetCrop = () => {
        setZoom(1);
        setPan({ x: 0, y: 0 });
    };

    const handleSave = async () => {
        if (!sourceUrl || !imageSize.width || saving) return;
        setSaving(true);
        try {
            const image = new Image();
            image.decoding = 'async';
            await new Promise((resolve, reject) => {
                image.onload = resolve;
                image.onerror = () => reject(new Error('Gambar tidak dapat dibaca.'));
                image.src = sourceUrl;
            });

            const scale = baseScale * zoom;
            const left = (STAGE_SIZE - imageSize.width * scale) / 2 + pan.x;
            const top = (STAGE_SIZE - imageSize.height * scale) / 2 + pan.y;
            const sourceX = clamp(-left / scale, 0, imageSize.width);
            const sourceY = clamp(-top / scale, 0, imageSize.height);
            const sourceSize = STAGE_SIZE / scale;

            const canvas = document.createElement('canvas');
            canvas.width = OUTPUT_SIZE;
            canvas.height = OUTPUT_SIZE;
            const context = canvas.getContext('2d', { alpha: false });
            if (!context) throw new Error('Browser tidak dapat memproses gambar.');

            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
            context.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

            const blob = await new Promise((resolve, reject) => {
                canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Gagal membuat hasil crop.')), 'image/webp', 0.86);
            });
            await onSave(new File([blob], `${file.name.replace(/\.[^.]+$/, '')}-crop.webp`, { type: 'image/webp' }));
        } finally {
            setSaving(false);
        }
    };

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Crop foto profil">
            <div className="w-full max-w-[390px] overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-raised)] shadow-2xl">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
                    <div>
                        <h2 className="text-base font-bold text-[var(--text-primary)]">Atur foto profil</h2>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">Geser dan zoom agar wajah tepat berada di tengah.</p>
                    </div>
                    <button type="button" onClick={onCancel} className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]" aria-label="Batalkan crop">
                        <X aria-hidden="true" className="h-4 w-4" />
                    </button>
                </div>

                <div className="p-4">
                    <div
                        className={`avatar-crop-stage mx-auto ${dragging ? 'is-dragging' : ''}`}
                        style={{ width: STAGE_SIZE, height: STAGE_SIZE }}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        tabIndex={0}
                        aria-label="Area crop foto. Gunakan panah untuk menggeser gambar."
                    >
                        {sourceUrl && (
                            <img
                                src={sourceUrl}
                                alt="Pratinjau crop foto"
                                onLoad={handleImageLoad}
                                draggable={false}
                                className="avatar-crop-image"
                                style={{
                                    width: renderedWidth,
                                    height: renderedHeight,
                                    left: '50%',
                                    top: '50%',
                                    transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px))`,
                                }}
                            />
                        )}
                        <span className="avatar-crop-guide" aria-hidden="true" />
                    </div>

                    <div className="mt-4 flex items-center gap-3">
                        <Minus aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                        <input type="range" min="1" max="3" step="0.01" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} className="min-w-0 flex-1 accent-[var(--accent)]" aria-label="Zoom foto" />
                        <Plus aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                        <button type="button" onClick={resetCrop} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]" aria-label="Reset posisi crop">
                            <RotateCcw aria-hidden="true" className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3">
                        <button type="button" onClick={onCancel} disabled={saving} className="min-h-11 rounded-lg border border-[var(--border-strong)] px-4 text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--surface-muted)] disabled:opacity-50">Batal</button>
                        <button type="button" onClick={handleSave} disabled={saving || !imageSize.width} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:cursor-wait disabled:opacity-60">
                            <Check aria-hidden="true" className="h-4 w-4" />
                            {saving ? 'Memproses...' : 'Gunakan foto'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
