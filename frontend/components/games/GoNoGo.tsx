'use client';

import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui';
import { getStorage, setStorage } from '@/lib/storage';

const BEST_KEY = 're-hardwire-game-best-gonogo';
const TRIALS = 30;
const TRIAL_MS = 1100;
const GAP_MIN_MS = 350;
const GAP_MAX_MS = 800;

type Cue = 'go' | 'nogo';

interface Trial {
  cue: Cue;
}

function buildTrials(): Trial[] {
  const trials: Trial[] = [];
  for (let i = 0; i < TRIALS; i += 1) {
    // 3 in 4 are go cues; shuffle-lite keeps runs of no-go from stacking.
    trials.push({ cue: Math.random() < 0.75 ? 'go' : 'nogo' });
  }
  return trials;
}

/**
 * Go / no-go: tap fast when the circle turns green, hold still when it turns
 * red. Thirty trials measuring quick responses and held-back ones — the same
 * brake the app asks for when an urge shows up. Best score stays on device.
 */
export function GoNoGo() {
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [cue, setCue] = useState<Cue | null>(null);
  const [progress, setProgress] = useState(0);
  const [best, setBest] = useState(0);
  const [tally, setTally] = useState({ hits: 0, misses: 0, stops: 0, falseAlarms: 0 });
  const trialIndexRef = useRef(0);
  const trialsRef = useRef<Trial[]>([]);
  const answeredRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const tallyRef = useRef(tally);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- storage is client-only; zero on the server render
    setBest(getStorage<number>(BEST_KEY) ?? 0);
  }, []);

  useEffect(() => {
    tallyRef.current = tally;
  }, [tally]);

  useEffect(() => () => timersRef.current.forEach((id) => window.clearTimeout(id)), []);

  const runTrial = (index: number) => {
    if (index >= TRIALS) {
      const t = tallyRef.current;
      const finalScore = Math.max(0, t.hits + t.stops - t.falseAlarms);
      setBest((currentBest) => {
        if (finalScore > currentBest) {
          setStorage(BEST_KEY, finalScore);
          return finalScore;
        }
        return currentBest;
      });
      setPhase('done');
      setCue(null);
      return;
    }
    trialIndexRef.current = index;
    answeredRef.current = false;
    setProgress(index);
    const trial = trialsRef.current[index];
    setCue(null);
    timersRef.current.push(
      window.setTimeout(() => {
        setCue(trial.cue);
        timersRef.current.push(
          window.setTimeout(() => {
            if (!answeredRef.current) {
              const missed = trial.cue === 'go';
              setTally((t) => (missed ? { ...t, misses: t.misses + 1 } : { ...t, stops: t.stops + 1 }));
            }
            const gap = GAP_MIN_MS + Math.floor(Math.random() * (GAP_MAX_MS - GAP_MIN_MS));
            timersRef.current.push(window.setTimeout(() => runTrial(index + 1), gap));
          }, TRIAL_MS),
        );
      }, GAP_MIN_MS),
    );
  };

  const start = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    trialsRef.current = buildTrials();
    tallyRef.current = { hits: 0, misses: 0, stops: 0, falseAlarms: 0 };
    setTally({ hits: 0, misses: 0, stops: 0, falseAlarms: 0 });
    setPhase('running');
    runTrial(0);
  };

  const tap = () => {
    if (phase !== 'running' || answeredRef.current) return;
    answeredRef.current = true;
    const current = trialsRef.current[trialIndexRef.current];
    setTally((t) =>
      current.cue === 'go' ? { ...t, hits: t.hits + 1 } : { ...t, falseAlarms: t.falseAlarms + 1 },
    );
  };

  const running = phase === 'running';
  const finalScore = Math.max(0, tally.hits + tally.stops - tally.falseAlarms);

  return (
    <div>
      {running && (
        <div className="mb-4 flex items-center justify-between text-xs text-slate-500">
          <span>
            Trial <span className="font-mono text-signal-300">{Math.min(progress + 1, TRIALS)}</span> of {TRIALS}
          </span>
          <span aria-live="polite">Tap green · hold on red</span>
        </div>
      )}

      <button
        type="button"
        onClick={tap}
        disabled={!running}
        aria-label={running ? 'Response pad. Tap here when the circle is green; do nothing when it is red.' : 'Response pad'}
        className="hw-focus grid min-h-36 w-full place-items-center rounded-2xl border border-edge bg-panel/50 p-6"
      >
        {running && cue === 'go' && (
          <span aria-hidden="true" className="block h-20 w-20 rounded-full bg-signal-400 shadow-[0_0_36px_-4px_rgba(34,211,238,0.6)]" />
        )}
        {running && cue === 'nogo' && (
          <span aria-hidden="true" className="block h-20 w-20 rounded-full bg-pulse-500 shadow-[0_0_36px_-4px_rgba(217,70,239,0.55)]" />
        )}
        {running && !cue && <span className="text-xs text-slate-600">wait…</span>}
        {!running && (
          <p className="max-w-xs text-center text-sm leading-relaxed text-slate-400">
            {phase === 'idle'
              ? 'A circle appears — tap fast when it is green, keep your hands still when it is red. Thirty rounds.'
              : `Done. ${tally.hits} fast taps, ${tally.stops} clean holds, ${tally.falseAlarms} jumped the red.${finalScore >= best && finalScore > 0 ? ' New personal best.' : ''}`}
          </p>
        )}
      </button>

      {(phase === 'idle' || phase === 'done') && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Best <span className="font-mono text-signal-300">{best}</span> points
          </p>
          <Button size="sm" variant="primary" onClick={start}>
            {phase === 'done' ? 'Play again' : 'Start round'}
          </Button>
        </div>
      )}
    </div>
  );
}
