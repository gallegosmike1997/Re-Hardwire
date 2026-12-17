'use client';

import { useRef, useState } from 'react';

import { Button, Icon } from '@/components/ui';

/** Total rubbing distance (px) needed to smooth the stone. */
const GOAL_PX = 3600;
const HAPTIC_EVERY_PX = 120;

const SETTLED_LINES = [
  'Smooth. Set it down for now — you can pick it back up any time.',
  'Worn soft. The worry can rest while the stone does.',
  'Smooth as river glass. Nothing to solve this second.',
];

/**
 * Worry stone: rub the stone with a finger or cursor and it slowly smooths
 * out. A soft sheen follows the pointer; reaching smooth shows a gentle
 * settling line and the stone resets on the next touch. Nothing is stored.
 */
export function WorryStone({ haptics }: { haptics: boolean }) {
  const [smooth, setSmooth] = useState(0);
  const [sheen, setSheen] = useState<{ x: number; y: number } | null>(null);
  const [settleCount, setSettleCount] = useState(0);
  const distanceRef = useRef(0);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const hapticMarkRef = useRef(0);
  const settled = smooth >= 100;

  const localPoint = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const buzz = () => {
    if (haptics && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(6);
      } catch {
        // Vibration unavailable; the sheen and progress carry the feedback.
      }
    }
  };

  const onDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (settled) {
      distanceRef.current = 0;
      hapticMarkRef.current = 0;
      setSmooth(0);
    }
    lastPointRef.current = localPoint(event);
    setSheen(lastPointRef.current);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const point = localPoint(event);
    setSheen(point);
    if (event.buttons === 0 && event.pointerType === 'mouse') return;
    const last = lastPointRef.current;
    if (!last) return;
    const step = Math.hypot(point.x - last.x, point.y - last.y);
    lastPointRef.current = point;
    distanceRef.current = Math.min(GOAL_PX, distanceRef.current + step);
    if (distanceRef.current >= GOAL_PX) {
      setSettleCount((count) => count + 1);
      buzz();
    }
    setSmooth(Math.round((distanceRef.current / GOAL_PX) * 100));
    if (distanceRef.current - hapticMarkRef.current >= HAPTIC_EVERY_PX) {
      hapticMarkRef.current = distanceRef.current;
      buzz();
    }
  };

  const onUp = () => {
    lastPointRef.current = null;
  };

  const reset = () => {
    distanceRef.current = 0;
    hapticMarkRef.current = 0;
    setSmooth(0);
  };

  const line = SETTLED_LINES[Math.max(0, settleCount - 1) % SETTLED_LINES.length];

  return (
    <div>
      <div
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        className="relative mx-auto h-40 w-full max-w-sm touch-none select-none overflow-hidden"
        style={{ borderRadius: '46% 54% 58% 42% / 52% 46% 54% 48%' }}
        role="slider"
        aria-label="Worry stone. Rub it with a finger or cursor to smooth it out."
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={smooth}
        aria-valuetext={settled ? 'Smooth' : `${smooth}% smooth`}
        tabIndex={0}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-slate-700/70 via-slate-800/80 to-ink shadow-[inset_0_2px_14px_rgba(255,255,255,0.06),inset_0_-10px_24px_rgba(0,0,0,0.55)]" />
        {sheen && !settled && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              left: sheen.x,
              top: sheen.y,
              background: 'radial-gradient(circle, rgba(148,197,255,0.22) 0%, rgba(148,197,255,0.05) 45%, transparent 70%)',
            }}
          />
        )}
        {settled && (
          <div className="absolute inset-0 grid place-items-center px-6 text-center">
            <p className="text-sm font-medium leading-relaxed text-signal-100">{line}</p>
          </div>
        )}
        {!settled && smooth === 0 && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center">
            <p className="text-xs leading-relaxed text-slate-400">
              Hold and rub the stone, the way you would a real one in a pocket.
            </p>
          </div>
        )}
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
          <span aria-hidden="true">Smoothness</span>
          <span className="font-mono text-signal-300">{smooth}%</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-panelsoft" aria-hidden="true">
          <div
            className="h-full rounded-full bg-gradient-to-r from-slate-500 to-signal-400 transition-[width] duration-200"
            style={{ width: `${smooth}%` }}
          />
        </div>
      </div>

      {settled && (
        <Button size="sm" variant="secondary" className="mt-3" onClick={reset}>
          <Icon name="refresh" size={14} />
          Pick it up again
        </Button>
      )}
    </div>
  );
}
