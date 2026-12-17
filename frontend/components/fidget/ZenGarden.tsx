'use client';

import { useEffect, useRef, useState } from 'react';

import { Button, Icon } from '@/components/ui';

const SAND_BG = '#232833';
const RAKE_COLOR = 'rgba(148, 163, 184, 0.5)';
const TEETH = [-5, 0, 5];

/**
 * Zen garden: drag across the sand to rake it into lines, like the gravel
 * gardens outside meditation halls. "Smooth the sand" rakes it flat again.
 * Nothing is stored; the garden resets when the page reloads.
 */
export function ZenGarden() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [strokes, setStrokes] = useState(0);

  const paintSand = (canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = SAND_BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // A little grain so the sand reads as texture, not a flat panel.
    for (let i = 0; i < 340; i += 1) {
      const x = Math.random() * canvas.width;
      const y = Math.random() * canvas.height;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.16)';
      ctx.fillRect(x, y, 1.4, 1.4);
    }
  };

  const fitCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    paintSand(canvas);
  };

  useEffect(() => {
    fitCanvas();
    const onResize = () => fitCanvas();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only canvas sizing
  }, []);

  const localPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const rakeLine = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const angle = Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = RAKE_COLOR;
    ctx.lineWidth = 2;
    for (const offset of TEETH) {
      ctx.beginPath();
      ctx.moveTo(from.x + Math.cos(angle) * offset, from.y + Math.sin(angle) * offset);
      ctx.lineTo(to.x + Math.cos(angle) * offset, to.y + Math.sin(angle) * offset);
      ctx.stroke();
    }
  };

  const onDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    fitCanvas();
    lastPointRef.current = localPoint(event);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.buttons === 0 && event.pointerType === 'mouse') return;
    const point = localPoint(event);
    const last = lastPointRef.current;
    if (!last) return;
    rakeLine(last, point);
    lastPointRef.current = point;
  };

  const onUp = () => {
    if (lastPointRef.current) setStrokes((count) => count + 1);
    lastPointRef.current = null;
  };

  const smooth = () => {
    const canvas = canvasRef.current;
    if (canvas) paintSand(canvas);
    lastPointRef.current = null;
    setStrokes(0);
  };

  return (
    <div>
      <canvas
        ref={canvasRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        className="h-44 w-full touch-none rounded-xl border border-edge shadow-[inset_0_2px_12px_rgba(0,0,0,0.45)]"
        role="application"
        aria-label="Zen garden. Drag to rake lines into the sand."
        tabIndex={0}
      />
      <div className="mt-3 flex items-center justify-between">
        <p className="text-xs text-slate-500">
          {strokes === 0 ? 'Drag slowly to rake the sand.' : `${strokes} rake ${strokes === 1 ? 'stroke' : 'strokes'} in the sand.`}
        </p>
        <Button size="sm" variant="secondary" onClick={smooth}>
          <Icon name="refresh" size={14} />
          Smooth the sand
        </Button>
      </div>
    </div>
  );
}
