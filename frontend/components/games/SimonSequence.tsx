'use client';

import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui';
import { getStorage, setStorage } from '@/lib/storage';

const BEST_KEY = 're-hardwire-game-best-simon';

type Pad = 0 | 1 | 2 | 3;
type Phase = 'idle' | 'watching' | 'input' | 'failed';

const PADS: Array<{ name: string; className: string; activeClass: string }> = [
  { name: 'cyan', className: 'border-signal-400/30 bg-signal-500/10', activeClass: 'bg-signal-400/80 shadow-[0_0_34px_-4px_rgba(34,211,238,0.9)]' },
  { name: 'violet', className: 'border-pulse-400/30 bg-pulse-500/10', activeClass: 'bg-pulse-400/80 shadow-[0_0_34px_-4px_rgba(167,139,250,0.9)]' },
  { name: 'amber', className: 'border-warmth/30 bg-warmth/10', activeClass: 'bg-warmth/80 shadow-[0_0_34px_-4px_rgba(251,191,36,0.9)]' },
  { name: 'green', className: 'border-win/30 bg-win/10', activeClass: 'bg-win/80 shadow-[0_0_34px_-4px_rgba(74,222,128,0.9)]' },
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomPad(): Pad {
  return Math.floor(Math.random() * 4) as Pad;
}

/**
 * Simon sequence: watch the pads light up, then repeat the pattern. One more
 * pad every round. Silent by design; the best round count stays on this
 * device.
 */
export function SimonSequence() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [sequence, setSequence] = useState<Pad[]>([]);
  const [active, setActive] = useState<Pad | null>(null);
  const [userIndex, setUserIndex] = useState(0);
  const [best, setBest] = useState(0);
  const playTokenRef = useRef(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- storage is client-only; zero on the server render
    setBest(getStorage<number>(BEST_KEY) ?? 0);
  }, []);

  // Playback loop: run while watching; a token cancels stale runs.
  useEffect(() => {
    if (phase !== 'watching') return;
    const token = ++playTokenRef.current;
    let cancelled = false;
    const onMs = Math.max(280, 560 - sequence.length * 24);
    const run = async () => {
      setActive(null);
      await sleep(550);
      for (const pad of sequence) {
        if (cancelled || playTokenRef.current !== token) return;
        setActive(pad);
        await sleep(onMs);
        if (cancelled || playTokenRef.current !== token) return;
        setActive(null);
        await sleep(Math.max(120, onMs * 0.4));
      }
      if (cancelled || playTokenRef.current !== token) return;
      setUserIndex(0);
      setPhase('input');
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [phase, sequence]);

  const start = () => {
    setSequence([randomPad()]);
    setPhase('watching');
  };

  const press = (pad: Pad) => {
    if (phase !== 'input') return;
    if (pad !== sequence[userIndex]) {
      const roundsDone = sequence.length - 1;
      if (roundsDone > best) {
        setBest(roundsDone);
        setStorage(BEST_KEY, roundsDone);
      }
      setActive(null);
      setPhase('failed');
      return;
    }
    if (userIndex + 1 >= sequence.length) {
      // Round complete: grow the sequence and hand back to the watcher.
      const next = [...sequence, randomPad()];
      if (next.length - 1 > best) {
        setBest(next.length - 1);
        setStorage(BEST_KEY, next.length - 1);
      }
      setSequence(next);
      setPhase('watching');
    } else {
      setUserIndex((index) => index + 1);
    }
  };

  const statusText = phase === 'idle'
    ? 'Press start, watch the pattern, repeat it back.'
    : phase === 'watching'
      ? 'Watch…'
      : phase === 'input'
        ? `Your turn — pad ${userIndex + 1} of ${sequence.length}`
        : 'Pattern broke. Every round you cleared still counts.';

  return (
    <div>
      <div className="grid grid-cols-2 gap-3" role="group" aria-label="Simon sequence pads">
        {PADS.map((pad, index) => (
          <button
            key={pad.name}
            type="button"
            disabled={phase !== 'input'}
            aria-label={`Pad ${index + 1} (${pad.name})`}
            onPointerDown={() => press(index as Pad)}
            className={[
              'hw-focus aspect-square rounded-2xl border transition-all duration-150',
              pad.className,
              active === index ? pad.activeClass : '',
              phase === 'input' ? 'cursor-pointer active:scale-95' : 'cursor-default',
            ].join(' ')}
          />
        ))}
      </div>

      <p className="mt-4 min-h-5 text-sm text-slate-300" aria-live="polite">{statusText}</p>
      <div className="mt-2 flex items-center gap-4 text-xs text-slate-500">
        <span>Round <span className="font-mono text-slate-300">{phase === 'idle' ? 0 : sequence.length}</span></span>
        <span>Best <span className="font-mono text-signal-300">{best}</span></span>
      </div>

      <div className="mt-3 flex gap-2">
        {(phase === 'idle' || phase === 'failed') && (
          <Button size="sm" variant="primary" onClick={start}>
            {phase === 'failed' ? 'Play again' : 'Start'}
          </Button>
        )}
        {(phase === 'watching' || phase === 'input') && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              playTokenRef.current += 1;
              setActive(null);
              setPhase('idle');
            }}
          >
            Stop
          </Button>
        )}
      </div>
    </div>
  );
}
