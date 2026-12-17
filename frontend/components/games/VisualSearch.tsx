'use client';

import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui';
import { getStorage, setStorage } from '@/lib/storage';

const BEST_KEY = 're-hardwire-game-best-search';
const ROUND_SECONDS = 60;
const PENALTY_SECONDS = 2;

interface Board {
  size: number;
  oddIndex: number;
  /** Hue shared by every regular cell. */
  hue: number;
  /** Hue of the odd cell — closer to the base hue at higher levels. */
  oddHue: number;
}

function randInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function makeBoard(level: number): Board {
  // Level 0 starts at 3×3; every 4 finds adds a row/column up to 6×6.
  const size = Math.min(6, 3 + Math.floor(level / 4));
  const cells = size * size;
  const hue = randInt(0, 359);
  const drift = Math.max(14, 70 - level * 4);
  const direction = Math.random() < 0.5 ? 1 : -1;
  return {
    size,
    oddIndex: randInt(0, cells - 1),
    hue,
    oddHue: (hue + drift * direction + 360) % 360,
  };
}

/**
 * Visual search: a field of near-identical dots with one that differs —
 * scan, tap the odd one out, and the field grows and the colors close in
 * as you go. Sixty seconds; best round stays on this device.
 */
export function VisualSearch() {
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [board, setBoard] = useState<Board>(() => makeBoard(0));
  const [secondsLeft, setSecondsLeft] = useState(ROUND_SECONDS);
  const [found, setFound] = useState(0);
  const [misses, setMisses] = useState(0);
  const [best, setBest] = useState(0);
  const [flash, setFlash] = useState<'hit' | 'miss' | null>(null);
  const deadlineRef = useRef(0);
  const foundRef = useRef(0);
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- storage is client-only; zero on the server render
    setBest(getStorage<number>(BEST_KEY) ?? 0);
  }, []);

  useEffect(() => {
    if (phase !== 'running') return;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.round((deadlineRef.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left <= 0) {
        clearInterval(timer);
        setPhase('done');
        if (foundRef.current > best) {
          setBest(foundRef.current);
          setStorage(BEST_KEY, foundRef.current);
        }
      }
    }, 250);
    return () => clearInterval(timer);
  }, [phase, best]);

  useEffect(() => () => {
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
  }, []);

  const start = () => {
    deadlineRef.current = Date.now() + ROUND_SECONDS * 1000;
    foundRef.current = 0;
    setSecondsLeft(ROUND_SECONDS);
    setFound(0);
    setMisses(0);
    setFlash(null);
    setBoard(makeBoard(0));
    setPhase('running');
  };

  const tap = (index: number) => {
    if (phase !== 'running') return;
    const hit = index === board.oddIndex;
    if (hit) {
      foundRef.current += 1;
      setFound(foundRef.current);
      setBoard(makeBoard(foundRef.current));
    } else {
      deadlineRef.current -= PENALTY_SECONDS * 1000;
      setMisses((current) => current + 1);
    }
    setFlash(hit ? 'hit' : 'miss');
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlash(null), 900);
  };

  const running = phase === 'running';

  return (
    <div>
      {running && (
        <div className="mb-4 flex items-center justify-between text-xs text-slate-500">
          <span>
            Found <span className="font-mono text-signal-300">{found}</span>
            <span className="ml-2">Missed <span className="font-mono text-slate-300">{misses}</span></span>
          </span>
          <span className="font-mono text-slate-300">{secondsLeft}s</span>
        </div>
      )}

      <div className="grid min-h-36 place-items-center rounded-2xl border border-edge bg-panel/50 p-4">
        {running ? (
          <div
            className="grid w-full gap-1.5"
            style={{ gridTemplateColumns: `repeat(${board.size}, minmax(0, 1fr))` }}
            role="grid"
            aria-label={`Search field, ${board.size} by ${board.size}. Tap the one dot with a different color.`}
          >
            {Array.from({ length: board.size * board.size }, (_, index) => (
              <button
                key={`${board.oddIndex}-${index}`}
                type="button"
                onClick={() => tap(index)}
                aria-label={index === board.oddIndex ? 'Candidate dot' : `Dot ${index + 1}`}
                className="hw-focus aspect-square w-full rounded-full transition-transform active:scale-90"
                style={{
                  background: `hsl(${index === board.oddIndex ? board.oddHue : board.hue}, 72%, 58%)`,
                }}
              />
            ))}
          </div>
        ) : (
          <p className="max-w-xs text-center text-sm leading-relaxed text-slate-400">
            {phase === 'idle'
              ? 'One dot in the field is a different color — tap it before the field grows and the colors close in. Sixty seconds.'
              : `Time. ${found} found, ${misses} off-target.${found >= best && found > 0 ? ' New personal best.' : ''}`}
          </p>
        )}
      </div>

      {running && (
        <p className="mt-2 min-h-4 text-center text-[11px] text-slate-600" aria-live="polite">
          {flash === 'hit' ? 'Found it.' : flash === 'miss' ? `Off-target — ${PENALTY_SECONDS}s gone.` : ''}
        </p>
      )}

      {(phase === 'idle' || phase === 'done') && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Best <span className="font-mono text-signal-300">{best}</span> in a round
          </p>
          <Button size="sm" variant="primary" onClick={start}>
            {phase === 'done' ? 'Play again' : 'Start round'}
          </Button>
        </div>
      )}
    </div>
  );
}
