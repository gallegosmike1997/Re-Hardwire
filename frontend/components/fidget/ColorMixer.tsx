'use client';

import { useEffect, useRef, useState } from 'react';

import { Button, Icon } from '@/components/ui';

/**
 * Color mixer: drag across the pad and a ribbon of light follows the
 * pointer — hue drifts as you move sideways, brightness as you move down.
 * Trails fade on their own. Nothing is stored.
 */
export function ColorMixer() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [active, setActive] = useState(false);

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
  };

  useEffect(() => {
    fitCanvas();
    const onResize = () => fitCanvas();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const fade = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.fillStyle = 'rgba(15, 18, 24, 0.055)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      frame = window.requestAnimationFrame(fade);
    };
    frame = window.requestAnimationFrame(fade);
    return () => window.cancelAnimationFrame(frame);
  }, [active]);

  const localPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const paint = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const width = canvas.width || 1;
    const height = canvas.height || 1;
    const hue = Math.round((to.x / width) * 300 + 180) % 360;
    const light = 78 - Math.round((to.y / height) * 32);
    const radius = 7 + Math.hypot(to.x - from.x, to.y - from.y) / 3;
    const gradient = ctx.createRadialGradient(to.x, to.y, 0, to.x, to.y, radius);
    gradient.addColorStop(0, `hsla(${hue}, 85%, ${light}%, 0.9)`);
    gradient.addColorStop(1, `hsla(${hue}, 85%, ${light}%, 0)`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(to.x, to.y, radius, 0, Math.PI * 2);
    ctx.fill();
  };

  const onDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    fitCanvas();
    const point = localPoint(event);
    lastPointRef.current = point;
    setActive(true);
    paint(point, point);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.buttons === 0 && event.pointerType === 'mouse') return;
    const point = localPoint(event);
    const last = lastPointRef.current ?? point;
    paint(last, point);
    lastPointRef.current = point;
  };

  const onUp = () => {
    lastPointRef.current = null;
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  return (
    <div>
      <canvas
        ref={canvasRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        className="h-44 w-full touch-none rounded-xl border border-edge bg-[#0f1218] shadow-[inset_0_2px_12px_rgba(0,0,0,0.5)]"
        role="application"
        aria-label="Color mixer. Drag to paint ribbons of light; they fade as you go."
        tabIndex={0}
      />
      <div className="mt-3 flex items-center justify-between">
        <p className="text-xs text-slate-500">Side to side shifts the color; up and down shifts the brightness.</p>
        <Button size="sm" variant="secondary" onClick={clear}>
          <Icon name="refresh" size={14} />
          Clear
        </Button>
      </div>
    </div>
  );
}
