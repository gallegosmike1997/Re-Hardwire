'use client';

import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui';
import { getStorage, setStorage } from '@/lib/storage';

const BEST_KEY = 're-hardwire-game-best-nback';
const LETTERS = ['B', 'C', 'D', 'K', 'M', 'P', 'T', 'V'];
const TOTAL_TRIALS = 20;
const TRIAL_MS = 2200;
const N_OPTIONS = [1, 2, 3] as const;

type Phase = 'idle' | 'running' | 'done';

/** ~1 in 3 trials from index N on is a match, by construction. */
function buildSequence(nBack: number): string[] {
  const letters: string[] = [];
  for (let i = 0; i < TOTAL_TRIALS; i += 1) {
    if (i >= nBack && Math.random() < 0.32) {
      letters.push(letters[i - nBack]);
    } else {
      let letter = LETTERS[Math.floor(Math.random() * LETTERS.length)];
      if (i >= nBack && letter === letters[i - nBack]) {
        letter = LETTERS[(LETTERS.indexOf(letter) + 1) % LETTERS.length];
      }
      letters.push(letter);
    }
  }
  return letters;
}

/**
 * N-back: letters appear one at a time; press Match when the current letter
 * equals the one N steps back. Working-memory load with a soft summary — no
 * verdicts, just counts.
 */
export function NBack() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [nBack, setNBack] = useState<number>(2);
  const [letters, setLetters] = useState<string[]>([]);
  const [trialIndex, setTrialIndex] = useState(0);
  const [pressed, setPressed] = useState<boolean[]>(() => Array(TOTAL_TRIALS).fill(false));
  const [best, setBest] = useState(0);
  const indexRef = useRef(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- storage is client-only; zero on the server render
    setBest(getStorage<number>(BEST_KEY) ?? 0);
  }, []);

  useEffect(() => {
    if (phase !== 'running') return;
    const timer = setInterval(() => {
      indexRef.current += 1;
      if (indexRef.current >= TOTAL_TRIALS) {
        clearInterval(timer);
        setPhase('done');
      }
      setTrialIndex(Math.min(indexRef.current, TOTAL_TRIALS - 1));
    }, TRIAL_MS);
    return () => clearInterval(timer);
  }, [phase]);

  const isMatch = (index: number): boolean => index >= nBack && letters[index] === letters[index - nBack];

  useEffect(() => {
    if (phase !== 'done') return;
    let net = 0;
    for (let i = 0; i < letters.length; i += 1) {
      if (isMatch(i) && pressed[i]) net += 1;
      if (!isMatch(i) && pressed[i]) net -= 1;
    }
    if (net > best) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- persist once when the run ends
      setBest(net);
      setStorage(BEST_KEY, net);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- score is frozen once the run ends
  }, [phase]);

  const start = () => {
    indexRef.current = 0;
    setLetters(buildSequence(nBack));
    setPressed(Array(TOTAL_TRIALS).fill(false));
    setTrialIndex(0);
    setPhase('running');
  };

  const pressMatch = () => {
    if (phase !== 'running') return;
    const index = indexRef.current;
    if (index >= TOTAL_TRIALS) return;
    setPressed((current) => {
      if (current[index]) return current;
      const next = [...current];
      next[index] = true;
      return next;
    });
  };

  const hits = letters.reduce((sum, _, i) => sum + (isMatch(i) && pressed[i] ? 1 : 0), 0);
  const missed = letters.reduce((sum, _, i) => sum + (isMatch(i) && !pressed[i] ? 1 : 0), 0);
  const extra = letters.reduce((sum, _, i) => sum + (!isMatch(i) && pressed[i] ? 1 : 0), 0);
  const canMatch = phase === 'running' && trialIndex >= nBack;

  return (
    <div>
      {phase === 'idle' && (
        <div className="mb-4 flex items-center gap-2 text-xs text-slate-400">
          <span>Memory load (N):</span>
          {N_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={nBack === option}
              onClick={() => setNBack(option)}
              className={[
                'hw-focus h-8 w-8 rounded-lg border font-mono text-xs transition-colors',
                nBack === option
                  ? 'border-signal-500/60 bg-signal-500/15 text-signal-300'
                  : 'border-edge bg-panel/60 text-slate-500 hover:text-slate-200',
              ].join(' ')}
            >
              {option}
            </button>
          ))}
        </div>
      )}

      <div
        className="grid min-h-36 place-items-center rounded-2xl border border-edge bg-panel/50"
        aria-live={phase === 'running' ? 'off' : 'polite'}
      >
        {phase === 'running' ? (
          <p className="font-mono text-5xl font-semibold tracking-tight text-slate-100">{letters[trialIndex]}</p>
        ) : (
          <p className="max-w-xs px-6 text-center text-sm leading-relaxed text-slate-400">
            {phase === 'idle'
              ? `Letters appear one at a time. Press Match when the letter equals the one ${nBack} back. Twenty trials.`
              : `Done. ${hits} matched, ${missed} slipped by, ${extra} extra presses.`}
          </p>
        )}
      </div>

      {phase === 'running' && (
        <div className="mt-4 flex items-center gap-3">
          <Button
            size="md"
            variant="primary"
            className="flex-1"
            onClick={pressMatch}
            aria-label={canMatch ? 'Match with the letter N steps back' : 'Match (no letter N steps back yet)'}
          >
            Match
          </Button>
          <span className="font-mono text-xs text-slate-500">
            {trialIndex + 1}/{TOTAL_TRIALS}
          </span>
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-3 text-xs text-slate-500">
        {phase === 'running' && (
          <span aria-live="polite">
            Hits <span className="font-mono text-signal-300">{hits}</span> · Missed{' '}
            <span className="font-mono text-slate-400">{missed}</span> · Extra{' '}
            <span className="font-mono text-slate-400">{extra}</span>
          </span>
        )}
        {phase !== 'running' && <span>Best net score <span className="font-mono text-signal-300">{best}</span></span>}
        {(phase === 'idle' || phase === 'done') && (
          <Button size="sm" variant="primary" onClick={start}>
            {phase === 'done' ? 'Run again' : 'Start run'}
          </Button>
        )}
      </div>
    </div>
  );
}
