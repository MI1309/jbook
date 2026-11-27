'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useTheme } from '@/context/ThemeContext';

/**
 * Parsing KanjiVG SVG string untuk mengekstrak path goresan berurutan
 */
function parseKanjiVGStrokes(svgString) {
    if (!svgString || typeof window === 'undefined') return [];

    try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(svgString, 'image/svg+xml');
        const pathElements = Array.from(doc.querySelectorAll('path'));

        // Filter hanya path yang merupakan goresan KanjiVG (biasanya punya id akhiran -s1, -s2, atau berada dalam g kvg:StrokePaths)
        const strokes = [];
        pathElements.forEach((pathEl, index) => {
            const d = pathEl.getAttribute('d');
            const id = pathEl.getAttribute('id') || `stroke-${index + 1}`;
            if (d && !id.includes('kvg:StrokeNumbers')) {
                strokes.push({
                    id,
                    d,
                    strokeNumber: index + 1,
                });
            }
        });

        return strokes;
    } catch (e) {
        console.error('Failed to parse KanjiVG SVG:', e);
        return [];
    }
}

/**
 * Memutar nada feedback sintetis singkat menggunakan Web Audio API
 */
function playAudioFeedback(type = 'success') {
    if (typeof window === 'undefined') return;
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        const ctx = new AudioContext();

        if (type === 'success') {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
            osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5
            gain.gain.setValueAtTime(0.15, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.2);
        } else if (type === 'celebrate') {
            [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.1);
                gain.gain.setValueAtTime(0.15, ctx.currentTime + i * 0.1);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + i * 0.1 + 0.25);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(ctx.currentTime + i * 0.1);
                osc.stop(ctx.currentTime + i * 0.1 + 0.25);
            });
        } else if (type === 'retry') {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(330, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.2);
            gain.gain.setValueAtTime(0.12, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.2);
        }
    } catch {
        // Silently catch audio restrictions
    }
}

export default function InteractiveStrokeCanvas({
    svgContent,
    character = '',
    size = 280,
    onComplete = null,
    onClose = null,
}) {
    const { theme } = useTheme();
    const isDark = theme === 'dark';

    const canvasRef = useRef(null);
    const [strokes, setStrokes] = useState([]);
    const [currentStrokeIdx, setCurrentStrokeIdx] = useState(0);
    const [completedStrokes, setCompletedStrokes] = useState([]);
    const [isDrawing, setIsDrawing] = useState(false);
    const [userPathPoints, setUserPathPoints] = useState([]);
    const [feedback, setFeedback] = useState({ text: 'Mulai goresan 1', type: 'info' });
    const [showGhost, setShowGhost] = useState(true);
    const [isCompleted, setIsCompleted] = useState(false);

    // Parse SVG when content changes
    useEffect(() => {
        if (!svgContent) return;
        const parsed = parseKanjiVGStrokes(svgContent);
        setStrokes(parsed);
        setCurrentStrokeIdx(0);
        setCompletedStrokes([]);
        setIsCompleted(false);
        setFeedback({ text: 'Tulis goresan 1 mengikuti panduan', type: 'info' });
    }, [svgContent]);

    // Redraw Canvas content (user strokes & active drawing)
    const renderCanvas = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Reset canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Draw Japanese Traditional Tianzige / 4-Square Grid
        ctx.save();
        ctx.strokeStyle = isDark ? '#27272a' : '#e4e4e7';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);

        // Horizontal midline
        ctx.beginPath();
        ctx.moveTo(0, canvas.height / 2);
        ctx.lineTo(canvas.width, canvas.height / 2);
        ctx.stroke();

        // Vertical midline
        ctx.beginPath();
        ctx.moveTo(canvas.width / 2, 0);
        ctx.lineTo(canvas.width / 2, canvas.height);
        ctx.stroke();

        ctx.restore();

        // Scale factor from KanjiVG 109x109 to Canvas pixels
        const scale = canvas.width / 109;

        // Render completed strokes
        completedStrokes.forEach((stroke) => {
            ctx.save();
            ctx.strokeStyle = isDark ? '#60a5fa' : '#2563eb'; // Blue 500 / 600
            ctx.lineWidth = 6 * (scale / 2.5);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            try {
                const path2d = new Path2D(stroke.d);
                ctx.scale(scale, scale);
                ctx.stroke(path2d);
            } catch (err) {
                console.error('Error drawing stroke Path2D:', err);
            }
            ctx.restore();
        });

        // Render current active user drawing path
        if (userPathPoints.length > 1) {
            ctx.save();
            ctx.strokeStyle = '#38bdf8'; // Sky 400
            ctx.lineWidth = 5 * (scale / 2.5);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            ctx.beginPath();
            ctx.moveTo(userPathPoints[0].x, userPathPoints[0].y);
            for (let i = 1; i < userPathPoints.length; i++) {
                ctx.lineTo(userPathPoints[i].x, userPathPoints[i].y);
            }
            ctx.stroke();
            ctx.restore();
        }
    }, [completedStrokes, userPathPoints, isDark]);

    useEffect(() => {
        renderCanvas();
    }, [renderCanvas]);

    // Convert mouse/touch coordinate to canvas space
    const getCanvasCoordinates = (e) => {
        const canvas = canvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return {
            x: clientX - rect.left,
            y: clientY - rect.top,
        };
    };

    // Evaluasi keakuratan goresan pengguna terhadap target KanjiVG stroke
    const evaluateStrokeAccuracy = (points, targetStroke) => {
        if (!targetStroke || points.length < 2) return false;

        const canvas = canvasRef.current;
        const scale = canvas.width / 109;

        // Buat path SVG temporer untuk mengukur panjang dan koordinat target
        const tempPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        tempPath.setAttribute('d', targetStroke.d);
        const totalLength = tempPath.getTotalLength();

        if (totalLength <= 0) return true;

        // Ambil titik awal dan akhir target stroke (dalam koordinat pixel canvas)
        const targetStartKvg = tempPath.getPointAtLength(0);
        const targetEndKvg = tempPath.getPointAtLength(totalLength);

        const targetStart = { x: targetStartKvg.x * scale, y: targetStartKvg.y * scale };
        const targetEnd = { x: targetEndKvg.x * scale, y: targetEndKvg.y * scale };

        const userStart = points[0];
        const userEnd = points[points.length - 1];

        // 1. Jarak titik awal (toleransi fleksibel ~25px)
        const startDist = Math.hypot(userStart.x - targetStart.x, userStart.y - targetStart.y);
        const maxStartTolerance = 30 * (scale / 2.5);

        if (startDist > maxStartTolerance) {
            setFeedback({
                text: 'Titik awal kurang tepat. Mulai dari lingkaran biru.',
                type: 'warning',
            });
            playAudioFeedback('retry');
            return false;
        }

        // 2. Panjang goresan pengguna
        let userLength = 0;
        for (let i = 1; i < points.length; i++) {
            userLength += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
        }
        const targetPixelLength = totalLength * scale;

        // Jika goresan titik (sangat pendek)
        if (targetPixelLength < 15 * scale) {
            return true;
        }

        if (userLength < targetPixelLength * 0.35) {
            setFeedback({
                text: 'Goresan terlalu pendek, selesaikan sampai ujung.',
                type: 'warning',
            });
            playAudioFeedback('retry');
            return false;
        }

        // 3. Arah goresan (vektor awal -> akhir)
        const targetVector = { x: targetEnd.x - targetStart.x, y: targetEnd.y - targetStart.y };
        const userVector = { x: userEnd.x - userStart.x, y: userEnd.y - userStart.y };

        const targetMag = Math.hypot(targetVector.x, targetVector.y);
        const userMag = Math.hypot(userVector.x, userVector.y);

        if (targetMag > 20 && userMag > 20) {
            const dotProduct = targetVector.x * userVector.x + targetVector.y * userVector.y;
            const cosTheta = dotProduct / (targetMag * userMag);

            if (cosTheta < 0.25) {
                setFeedback({
                    text: 'Arah goresan terbalik. Ikuti garis panduan.',
                    type: 'warning',
                });
                playAudioFeedback('retry');
                return false;
            }
        }

        // Sukses!
        return true;
    };

    // Pointer event handlers (mouse & touch)
    const handlePointerDown = (e) => {
        if (isCompleted || currentStrokeIdx >= strokes.length) return;
        e.preventDefault();
        const pt = getCanvasCoordinates(e);
        setIsDrawing(true);
        setUserPathPoints([pt]);
    };

    const handlePointerMove = (e) => {
        if (!isDrawing || isCompleted) return;
        e.preventDefault();
        const pt = getCanvasCoordinates(e);
        setUserPathPoints((prev) => [...prev, pt]);
    };

    const handlePointerUp = (e) => {
        if (!isDrawing || isCompleted) return;
        e.preventDefault();
        setIsDrawing(false);

        if (userPathPoints.length < 2) {
            setUserPathPoints([]);
            return;
        }

        const targetStroke = strokes[currentStrokeIdx];
        const isCorrect = evaluateStrokeAccuracy(userPathPoints, targetStroke);

        if (isCorrect) {
            const nextCompleted = [...completedStrokes, targetStroke];
            setCompletedStrokes(nextCompleted);
            setUserPathPoints([]);

            const nextIdx = currentStrokeIdx + 1;
            setCurrentStrokeIdx(nextIdx);

            if (nextIdx >= strokes.length) {
                setIsCompleted(true);
                setFeedback({ text: 'Sempurna! Seluruh goresan tepat! 🎉', type: 'success' });
                playAudioFeedback('celebrate');
                if (onComplete) onComplete();
            } else {
                setFeedback({ text: `Bagus! Lanjut ke goresan ${nextIdx + 1}`, type: 'success' });
                playAudioFeedback('success');
            }
        } else {
            // Hapus gambar salah pengguna agar bisa diulang
            setTimeout(() => {
                setUserPathPoints([]);
            }, 300);
        }
    };

    const handleReset = () => {
        setCurrentStrokeIdx(0);
        setCompletedStrokes([]);
        setUserPathPoints([]);
        setIsCompleted(false);
        setFeedback({ text: 'Mulai goresan 1', type: 'info' });
    };

    const handleUndo = () => {
        if (currentStrokeIdx <= 0) return;
        const prevIdx = currentStrokeIdx - 1;
        setCurrentStrokeIdx(prevIdx);
        setCompletedStrokes((prev) => prev.slice(0, prevIdx));
        setUserPathPoints([]);
        setIsCompleted(false);
        setFeedback({ text: `Ulangi goresan ${prevIdx + 1}`, type: 'info' });
    };

    const currentTargetStroke = strokes[currentStrokeIdx] || null;

    // Titik awal target stroke untuk lingkaran petunjuk
    const getStartPointCoordinates = () => {
        if (!currentTargetStroke || typeof window === 'undefined') return null;
        try {
            const tempPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            tempPath.setAttribute('d', currentTargetStroke.d);
            const pt = tempPath.getPointAtLength(0);
            const scale = size / 109;
            return { x: pt.x * scale, y: pt.y * scale };
        } catch {
            return null;
        }
    };

    const startPt = getStartPointCoordinates();

    return (
        <div className="flex flex-col items-center select-none w-full max-w-sm mx-auto">
            {/* Header info */}
            <div className="w-full flex items-center justify-between mb-3 px-1">
                <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-blue-500">
                        {character ? `Menulis Kanji ${character}` : 'Kanvas Menulis'}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full font-bold bg-blue-500/10 text-blue-500 border border-blue-500/20">
                        Goresan {Math.min(currentStrokeIdx + 1, strokes.length)} / {strokes.length || 0}
                    </span>
                </div>

                {onClose && (
                    <button
                        onClick={onClose}
                        className="text-xs font-bold text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                    >
                        ✕ Tutup
                    </button>
                )}
            </div>

            {/* Interactive Drawing Box */}
            <div
                className="relative rounded-3xl border-2 border-[var(--border-color)] overflow-hidden shadow-xl bg-[var(--card-bg)] flex items-center justify-center touch-none"
                style={{ width: size, height: size }}
            >
                {/* SVG Ghost Guide in Background */}
                {showGhost && (
                    <svg
                        viewBox="0 0 109 109"
                        className="absolute inset-0 w-full h-full pointer-events-none opacity-20 dark:opacity-15"
                        style={{ fill: 'none', stroke: isDark ? '#ffffff' : '#000000', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' }}
                    >
                        {strokes.map((s, i) => (
                            <path key={s.id || i} d={s.d} />
                        ))}
                    </svg>
                )}

                {/* Current Active Stroke Ghost Guide (Highlit in Red/Pink for direction) */}
                {currentTargetStroke && !isCompleted && (
                    <svg
                        viewBox="0 0 109 109"
                        className="absolute inset-0 w-full h-full pointer-events-none opacity-50 dark:opacity-60 animate-pulse"
                        style={{ fill: 'none', stroke: '#f43f5e', strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round', strokeDasharray: '4 4' }}
                    >
                        <path d={currentTargetStroke.d} />
                    </svg>
                )}

                {/* Start Point Guidance Circle */}
                {startPt && !isCompleted && (
                    <div
                        className="absolute pointer-events-none -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center animate-ping duration-1000"
                        style={{ left: startPt.x, top: startPt.y, width: 18, height: 18 }}
                    >
                        <div className="w-3.5 h-3.5 rounded-full bg-blue-500 shadow-md shadow-blue-500/50" />
                    </div>
                )}
                {startPt && !isCompleted && (
                    <div
                        className="absolute pointer-events-none -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center"
                        style={{ left: startPt.x, top: startPt.y, width: 14, height: 14 }}
                    >
                        <div className="w-3 h-3 rounded-full bg-white dark:bg-black border-2 border-blue-500" />
                    </div>
                )}

                {/* HTML5 Drawing Canvas */}
                <canvas
                    ref={canvasRef}
                    width={size}
                    height={size}
                    className="relative z-10 cursor-crosshair"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                />
            </div>

            {/* Dynamic Real-time Guidance Message */}
            <div className={`mt-3 px-4 py-2 rounded-xl text-xs font-bold text-center w-full transition-all ${
                feedback.type === 'success'
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                    : feedback.type === 'warning'
                    ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                    : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
            }`}>
                {feedback.text}
            </div>

            {/* Canvas Toolbar Controls */}
            <div className="flex items-center justify-between w-full mt-3 gap-2">
                <button
                    type="button"
                    onClick={handleUndo}
                    disabled={currentStrokeIdx === 0}
                    className={`flex-1 py-2 px-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1 ${
                        currentStrokeIdx === 0
                            ? 'opacity-40 cursor-not-allowed border-gray-200 dark:border-gray-800'
                            : 'hover:border-blue-500 text-foreground border-[var(--border-color)]'
                    }`}
                    title="Urungkan goresan terakhir"
                >
                    ↩ Undo
                </button>

                <button
                    type="button"
                    onClick={handleReset}
                    className="flex-1 py-2 px-2.5 rounded-xl border border-[var(--border-color)] hover:border-blue-500 text-xs font-bold text-foreground transition flex items-center justify-center gap-1"
                    title="Ulangi dari awal"
                >
                    🔄 Reset
                </button>

                <button
                    type="button"
                    onClick={() => setShowGhost(!showGhost)}
                    className={`flex-1 py-2 px-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-1 ${
                        showGhost
                            ? 'bg-blue-500/10 border-blue-500/30 text-blue-500'
                            : 'border-[var(--border-color)] text-gray-500'
                    }`}
                    title="Tampilkan / sembunyikan bayangan panduan"
                >
                    👁️ {showGhost ? 'Hint ON' : 'Hint OFF'}
                </button>
            </div>
        </div>
    );
}
