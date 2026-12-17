import React, { useEffect, useRef } from 'react';
import { H, RGBFrame, W } from '../ledSim';

interface MatrixCanvasProps {
  frame?: RGBFrame | null;
  animateFrame?: (nowMs: number) => RGBFrame;
  brightness?: number; // 0..255
  size?: 'sm' | 'md' | 'lg';
  interactive?: boolean;
  onPixelAction?: (x: number, y: number, isStart: boolean) => void;
  onSwipe?: (dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'TAP') => void;
  className?: string;
}

export const MatrixCanvas: React.FC<MatrixCanvasProps> = ({
  frame,
  animateFrame,
  brightness = 200,
  size = 'lg',
  interactive = false,
  onPixelAction,
  onSwipe,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<RGBFrame | null | undefined>(frame);
  const animRef = useRef(animateFrame);
  const briRef = useRef(brightness);
  const drawingRef = useRef(false);
  const lastCellRef = useRef<string>('');
  const swipeStartRef = useRef<{ x: number; y: number; t: number } | null>(null);

  frameRef.current = frame;
  animRef.current = animateFrame;
  briRef.current = brightness;

  const cellPx = size === 'sm' ? 10 : size === 'md' ? 22 : 34;
  const pad = size === 'sm' ? 4 : size === 'md' ? 10 : 14;
  const width = W * cellPx + pad * 2;
  const height = H * cellPx + pad * 2;

  useEffect(() => {
    let raf = 0;
    let lastDraw = 0;

    const draw = (now: number) => {
      const interval = size === 'sm' ? 66 : 30; // ~15fps for small thumbnails, ~33fps for main matrix
      if (now - lastDraw >= interval) {
        lastDraw = now;
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const rgb = animRef.current ? animRef.current(now) : frameRef.current;
            ctx.fillStyle = '#07080d';
            ctx.fillRect(0, 0, width, height);

            const scale = Math.max(0.32, Math.min(1, 0.25 + (briRef.current / 255) * 0.75));
            const ledRadius = size === 'sm' ? cellPx * 0.36 : cellPx * 0.34;

            for (let y = 0; y < H; y++) {
              for (let x = 0; x < W; x++) {
                const cx = pad + x * cellPx + cellPx / 2;
                const cy = pad + y * cellPx + cellPx / 2;
                let r = 14, g = 16, b = 24;
                if (rgb) {
                  const idx = (y * W + x) * 3;
                  r = Math.round(rgb[idx] * scale);
                  g = Math.round(rgb[idx + 1] * scale);
                  b = Math.round(rgb[idx + 2] * scale);
                }

                const lum = r + g + b;
                if (lum > 30 && size !== 'sm') {
                  const grad = ctx.createRadialGradient(cx, cy, ledRadius * 0.2, cx, cy, cellPx * 0.68);
                  grad.addColorStop(0, `rgba(${r},${g},${b},0.55)`);
                  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
                  ctx.fillStyle = grad;
                  ctx.beginPath();
                  ctx.arc(cx, cy, cellPx * 0.68, 0, Math.PI * 2);
                  ctx.fill();
                }

                ctx.fillStyle = lum > 8 ? `rgb(${r},${g},${b})` : '#141722';
                ctx.beginPath();
                ctx.arc(cx, cy, ledRadius, 0, Math.PI * 2);
                ctx.fill();

                if (lum > 180 && size !== 'sm') {
                  ctx.fillStyle = 'rgba(255,255,255,0.28)';
                  ctx.beginPath();
                  ctx.arc(cx - ledRadius * 0.22, cy - ledRadius * 0.22, ledRadius * 0.32, 0, Math.PI * 2);
                  ctx.fill();
                }
              }
            }
          }
        }
      }
      if (animRef.current || frameRef.current) {
        raf = requestAnimationFrame(draw);
      }
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [width, height, cellPx, pad, size, frame, animateFrame]);

  const getCellFromEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * width;
    const py = ((e.clientY - rect.top) / rect.height) * height;
    const x = Math.floor((px - pad) / cellPx);
    const y = Math.floor((py - pad) / cellPx);
    if (x < 0 || x >= W || y < 0 || y >= H) return null;
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (onSwipe) {
      e.currentTarget.setPointerCapture(e.pointerId);
      swipeStartRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
      return;
    }
    if (!interactive || !onPixelAction) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const cell = getCellFromEvent(e);
    if (cell) {
      lastCellRef.current = `${cell.x},${cell.y}`;
      onPixelAction(cell.x, cell.y, true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!interactive || !drawingRef.current || !onPixelAction) return;
    const cell = getCellFromEvent(e);
    if (cell) {
      const key = `${cell.x},${cell.y}`;
      if (key !== lastCellRef.current) {
        lastCellRef.current = key;
        onPixelAction(cell.x, cell.y, false);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (onSwipe && swipeStartRef.current) {
      const dx = e.clientX - swipeStartRef.current.x;
      const dy = e.clientY - swipeStartRef.current.y;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      swipeStartRef.current = null;
      if (Math.max(absX, absY) < 16) {
        onSwipe('TAP');
      } else if (absX > absY) {
        onSwipe(dx > 0 ? 'RIGHT' : 'LEFT');
      } else {
        onSwipe(dy > 0 ? 'DOWN' : 'UP');
      }
      return;
    }
    drawingRef.current = false;
    lastCellRef.current = '';
  };

  return (
    <div className={`matrix-frame ${size === 'sm' ? 'matrix-frame-sm' : ''} ${className}`}>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          touchAction: interactive || onSwipe ? 'none' : 'auto',
          cursor: interactive ? 'crosshair' : onSwipe ? 'pointer' : 'default',
        }}
      />
    </div>
  );
};
