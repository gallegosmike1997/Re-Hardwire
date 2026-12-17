'use client';

import { useState } from 'react';

import { Button, Icon } from '@/components/ui';

/**
 * Flip counter: a mechanical tally. Tap the number to flip it up one; the
 * minus button takes one back; reset zeroes it. A pocket clicker for pacing
 * a task, counting breaths, or just having somewhere to put energy.
 */
export function FlipCounter({ haptics }: { haptics: boolean }) {
  const [count, setCount] = useState(0);

  const buzz = (ms: number) => {
    if (haptics && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(ms);
      } catch {
        // Vibration unavailable; the flip animation carries the feedback.
      }
    }
  };

  const bump = (delta: number) => {
    setCount((current) => Math.max(0, current + delta));
    buzz(delta > 0 ? 8 : 5);
  };

  return (
    <div>
      <button
        type="button"
        onClick={() => bump(1)}
        aria-label={`Counter at ${count}. Tap to add one.`}
        className="hw-focus mx-auto flex h-44 w-full max-w-xs touch-none select-none items-center justify-center rounded-2xl border border-edge bg-panel/70 shadow-[inset_0_2px_10px_rgba(0,0,0,0.4)]"
      >
        <span
          key={count}
          aria-hidden="true"
          className="block font-mono text-7xl font-semibold text-signal-200"
          style={{ transform: count % 2 === 0 ? 'none' : 'translateY(-2px)' }}
        >
          {count}
        </span>
      </button>
      <div className="mt-3 flex items-center justify-between">
        <p className="text-xs text-slate-500">
          {count === 0 ? 'Tap the counter to flip it up one.' : 'Tap to keep counting.'}
        </p>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => bump(-1)} disabled={count === 0} aria-label="Take one back">
            <Icon name="close" size={14} />
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setCount(0)} disabled={count === 0}>
            <Icon name="refresh" size={14} />
            Reset
          </Button>
        </div>
      </div>
    </div>
  );
}
