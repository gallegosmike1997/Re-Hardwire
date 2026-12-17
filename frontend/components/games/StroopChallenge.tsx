'use client';

import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui';
import { getStorage, setStorage } from '@/lib/storage';

const BEST_KEY = 're-hardwire-game-best-stroop';
const ROUND_SECONDS = 60;

const COLORS = [
  { name: 'Red', css: '#f87171' },
  { name: 'Yellow', css: '#fbbf24' },
  { name: 'Green', css: '#4ade80' },
  { name: 'Blue', css: '#60a5fa' },
] as const;

interface Trial {
  /** The colour word shown. */
  word: number;
  /** The ink colour the word is painted in (the correct answer). */
  ink: number;
}

function nextTrial(): Trial {
  const word = Math.floor(Math.random() * COLORS.length);
  // 3 of 4 trials conflict, so the reading reflex keeps getting tested.
  const ink = Math.random() < 0.75
    ? (word + 1 + Math.floor(Math.random() * (COLORS.length - 1))) % COLORS.length
    : word;
  return { word, ink };
}

/**
 * Stroop challenge: a colour word appears painted in a different ink; tap the
 * ink colour, not the word, against the clock. Sixty-second rounds; the best
 * score stays on this device.
 */
export function StroopChallenge() {
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [trial, setTrial] = useState<Trial>(() => nextTrial());
  const [secondsLeft, setSecondsLeft] = useState(ROUND_SECONDS);
  const [score, setScore] = useState(0);
  const [misses, setMisses] = useState(0);
  const [best, setBest] = useState(0);
  const deadlineRef = useRef(0);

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
      }
    }, 250);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'done') return;
    if (score > best) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- persist the final score exactly once, when the round ends
      setBest(score);
      setStorage(BEST_KEY, score);
    }
  }, [phase, score, best]);

  const start = () => {
    deadlineRef.current = Date.now() + ROUND_SECONDS * 1000;
    setSecondsLeft(ROUND_SECONDS);
    setScore(0);
    setMisses(0);
    setTrial(nextTrial());
    setPhase('running');
  };

  const answer = (ink: number) => {
    if (phase !== 'running') return;
    if (ink === trial.ink) setScore((current) => current + 1);
    else setMisses((current) => current + 1);
    setTrial(nextTrial());
  };

  const attempted = score + misses;
  const accuracy = attempted > 0 ? Math.round((score / attempted) * 100) : 0;

  return (
    <div>
      {phase === 'running' && (
        <div className="mb-4 flex items-center justify-between text-xs text-slate-500">
          <span>
            Score <span className="font-mono text-signal-300">{score}</span>
            <span className="ml-2">Missed <span className="font-mono text-slate-400">{misses}</span></span>
          </span>
          <span className="font-mono text-slate-300" aria-live="off">{secondsLeft}s</span>
        </div>
      )}

      <div
        className="grid min-h-36 place-items-center rounded-2xl border border-edge bg-panel/50 p-6"
        aria-live={phase === 'running' ? 'polite' : 'off'}
        aria-label={phase === 'running' ? `Colour word: ${COLORS[trial.word].name}, painted ${COLORS[trial.ink].name}` : undefined}
      >
        {phase === 'running' ? (
          <p
            className="text-balance text-center text-4xl font-semibold tracking-tight"
            style={{ color: COLORS[trial.ink].css }}
          >
            {COLORS[trial.word].name}
          </p>
        ) : (
          <p className="max-w-xs text-center text-sm leading-relaxed text-slate-400">
            {phase === 'idle'
              ? 'A colour word appears, painted in a different ink. Tap the INK colour, not the word, for sixty seconds.'
              : `Time. ${score} correct, ${accuracy}% accurate.${score >= best && score > 0 ? ' New personal best.' : ''}`}
          </p>
        )}
      </div>

      {phase === 'running' && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {COLORS.map((color, index) => (
            <button
              key={color.name}
              type="button"
              onClick={() => answer(index)}
              aria-label={`Answer ${color.name}`}
              className="hw-focus flex min-h-12 items-center justify-center gap-2.5 rounded-xl border border-edge bg-panel/60 text-sm font-medium text-slate-200 transition-colors hover:border-signal-500/40 active:scale-[0.98]"
            >
              <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ background: color.css }} />
              {color.name}
            </button>
          ))}
        </div>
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
