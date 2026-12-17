'use client';

import { useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/ui';

/**
 * Stress ball: press and hold to squeeze it, let go to feel it spring back.
 * Tracks squeezes and total hold time for this visit only — nothing stored.
 */
export function StressBall({ haptics }: { haptics: boolean }) {
  const [squeezing, setSqueezing] = useState(false);
  const [squeezes, setSqueezes] = useState(0);
  const [holdSeconds, setHoldSeconds] = useState(0);
  const holdStartRef = useRef<number | null>(null);

  useEffect(() => {
    if (!squeezing) return;
    const started = performance.now();
    const timer = window.setInterval(() => {
      setHoldSeconds((total) => total + (performance.now() - started) / 1000);
    }, 500);
    return () => window.clearInterval(timer);
  }, [squeezing]);

  const buzz = (ms: number) => {
    if (haptics && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(ms);
      } catch {
        // Vibration unavailable; the visual squeeze carries the feedback.
      }
    }
  };

  const squeeze = () => {
    if (squeezing) return;
    holdStartRef.current = performance.now();
    setSqueezing(true);
    setSqueezes((count) => count + 1);
    buzz(18);
  };

  const release = () => {
    if (!squeezing) return;
    const start = holdStartRef.current;
    if (start !== null) {
      setHoldSeconds((total) => total + (performance.now() - start) / 1000);
      holdStartRef.current = null;
    }
    setSqueezing(false);
    buzz(8);
  };

  return (
    <div>
      <button
        type="button"
        onPointerDown={squeeze}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
        aria-pressed={squeezing}
        aria-label="Stress ball. Press and hold to squeeze it."
        className="mx-auto flex h-44 w-full max-w-xs touch-none select-none items-center justify-center"
      >
        <span
          aria-hidden="true"
          className="block h-36 w-36 rounded-full bg-gradient-to-br from-pulse-500/80 via-pulse-600/70 to-ink shadow-[0_18px_40px_-18px_rgba(217,70,239,0.55),inset_0_-12px_24px_rgba(0,0,0,0.5),inset_0_6px_16px_rgba(255,255,255,0.12)]"
          style={{
            transform: squeezing ? 'scale(0.78, 0.66)' : 'scale(1)',
            transition: squeezing
              ? 'transform 140ms ease-out'
              : 'transform 420ms cubic-bezier(0.22, 1.4, 0.36, 1)',
          }}
        />
      </button>
      <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
        <span>
          {squeezing ? 'Squeezing… let go when ready.' : 'Press and hold the ball, then let go.'}
        </span>
        <span className="flex items-center gap-1 font-mono text-signal-300">
          <Icon name="activity" size={13} />
          {squeezes} · {holdSeconds.toFixed(1)}s
        </span>
      </div>
    </div>
  );
}
