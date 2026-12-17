'use client';

import { useState } from 'react';

import { Button, Icon } from '@/components/ui';

const ROWS = 5;
const COLS = 6;
const TOTAL = ROWS * COLS;

/**
 * Bubble pop sheet: tap bubbles to pop them, refill when the sheet is spent.
 * Purely local and ephemeral — nothing is stored or sent anywhere.
 */
export function BubblePop({ haptics }: { haptics: boolean }) {
  const [popped, setPopped] = useState<Set<number>>(() => new Set());

  const pop = (index: number) => {
    if (popped.has(index)) return;
    setPopped((current) => new Set(current).add(index));
    if (haptics && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(10);
      } catch {
        // Vibration is unavailable or blocked; the visual pop is enough.
      }
    }
  };

  const remaining = TOTAL - popped.size;

  return (
    <div>
      <div className="grid grid-cols-6 gap-2" role="group" aria-label="Bubble pop sheet">
        {Array.from({ length: TOTAL }, (_, index) => {
          const isPopped = popped.has(index);
          return (
            <button
              key={index}
              type="button"
              aria-label={isPopped ? `Bubble ${index + 1}, popped` : `Pop bubble ${index + 1}`}
              aria-pressed={isPopped}
              onPointerDown={() => pop(index)}
              className={[
                'hw-focus aspect-square rounded-full border transition-all duration-200',
                isPopped
                  ? 'scale-90 border-edge/60 bg-panel/40 shadow-inner'
                  : 'border-signal-400/25 bg-gradient-to-br from-signal-400/25 via-signal-500/10 to-pulse-500/15 hover:border-signal-400/50 active:scale-75',
              ].join(' ')}
            />
          );
        })}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          {remaining === 0 ? 'Sheet spent. A fresh one is one tap away.' : `${remaining} of ${TOTAL} bubbles left.`}
        </p>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setPopped(new Set())}
          disabled={remaining === TOTAL}
        >
          <Icon name="refresh" size={14} />
          Refill
        </Button>
      </div>
    </div>
  );
}
