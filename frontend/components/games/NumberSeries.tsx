'use client';

import { useEffect, useState } from 'react';

import { Button } from '@/components/ui';
import { getStorage, setStorage } from '@/lib/storage';

const BEST_KEY = 're-hardwire-game-best-series';
const ROUND_SIZE = 10;

interface Puzzle {
  /** The visible terms, with the missing one already cut off. */
  terms: number[];
  answer: number;
  /** How the sequence works, revealed after answering. */
  rule: string;
  choices: number[];
}

function randInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makePuzzle(level: number): Puzzle {
  const kinds = level < 4
    ? ['arith', 'double']
    : level < 7
      ? ['arith', 'double', 'alt', 'square']
      : ['arith', 'double', 'alt', 'square', 'fib'];
  const kind = kinds[randInt(0, kinds.length - 1)];
  let terms: number[] = [];
  let next = 0;
  let rule = '';

  if (kind === 'arith') {
    const start = randInt(1, 12);
    const step = randInt(2, 11);
    for (let i = 0; i < 6; i += 1) terms.push(start + step * i);
    next = start + step * 6;
    rule = `add ${step} each step`;
  } else if (kind === 'double') {
    const start = randInt(1, 5);
    for (let i = 0; i < 6; i += 1) terms.push(start * 2 ** i);
    next = start * 2 ** 6;
    rule = 'double each step';
  } else if (kind === 'alt') {
    let a = randInt(4, 14);
    const up = randInt(3, 9);
    const down = randInt(1, up - 1);
    terms.push(a);
    for (let i = 0; i < 5; i += 1) {
      a = i % 2 === 0 ? a + up : a - down;
      terms.push(a);
    }
    next = terms[5] + up;
    rule = `add ${up}, then subtract ${down}, alternating`;
  } else if (kind === 'square') {
    const offset = randInt(0, 3);
    for (let i = 1; i <= 6; i += 1) terms.push(i * i + offset);
    next = 7 * 7 + offset;
    rule = offset === 0 ? 'square numbers' : `square numbers plus ${offset}`;
  } else {
    const a = randInt(1, 4);
    const b = randInt(2, 6);
    terms = [a, b];
    for (let i = 2; i < 6; i += 1) terms.push(terms[i - 1] + terms[i - 2]);
    next = terms[4] + terms[5];
    rule = 'each number is the sum of the two before it';
  }

  const shown = terms.slice(0, 5);
  const answer = next;
  const choices = new Set<number>([answer]);
  while (choices.size < 4) {
    const spread = Math.max(2, Math.round(answer * 0.12));
    const candidate = answer + randInt(-spread, spread);
    if (candidate !== answer && candidate > 0) choices.add(candidate);
  }
  return { terms: shown, answer, rule, choices: shuffle([...choices]) };
}

/**
 * Number series: see five terms, pick the sixth. Sequences cover adding,
 * doubling, alternating steps, squares, and Fibonacci-style sums; later
 * questions mix in the trickier rules. Best round stays on this device.
 */
export function NumberSeries() {
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [puzzle, setPuzzle] = useState<Puzzle>(() => makePuzzle(0));
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [lastResult, setLastResult] = useState<'correct' | 'wrong' | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- storage is client-only; zero on the server render
    setBest(getStorage<number>(BEST_KEY) ?? 0);
  }, []);

  const start = () => {
    setScore(0);
    setIndex(0);
    setLastResult(null);
    setPuzzle(makePuzzle(0));
    setPhase('running');
  };

  const answer = (choice: number) => {
    if (phase !== 'running') return;
    const correct = choice === puzzle.answer;
    if (correct) setScore((current) => current + 1);
    setLastResult(correct ? 'correct' : 'wrong');
    const nextIndex = index + 1;
    if (nextIndex >= ROUND_SIZE) {
      setPhase('done');
      if (score + (correct ? 1 : 0) > best) {
        setBest(score + (correct ? 1 : 0));
        setStorage(BEST_KEY, score + (correct ? 1 : 0));
      }
      return;
    }
    setIndex(nextIndex);
    setPuzzle(makePuzzle(nextIndex));
  };

  return (
    <div>
      {phase === 'running' && (
        <div className="mb-4 flex items-center justify-between text-xs text-slate-500">
          <span>
            Question <span className="font-mono text-signal-300">{index + 1}</span> of {ROUND_SIZE}
          </span>
          <span>
            Score <span className="font-mono text-signal-300">{score}</span>
          </span>
        </div>
      )}

      <div className="grid min-h-36 place-items-center rounded-2xl border border-edge bg-panel/50 p-6">
        {phase === 'running' ? (
          <p className="text-center font-mono text-2xl font-semibold tracking-tight text-slate-100 sm:text-3xl">
            {puzzle.terms.join(', ')}, <span className="text-signal-300">?</span>
          </p>
        ) : (
          <p className="max-w-xs text-center text-sm leading-relaxed text-slate-400">
            {phase === 'idle'
              ? 'Five numbers with a rule behind them — find the rule and pick the sixth. Ten questions; the rules get sneaky as you go.'
              : `Done. ${score} of ${ROUND_SIZE} found the rule.${score >= best && score > 0 ? ' New personal best.' : ''}`}
          </p>
        )}
      </div>

      {phase === 'running' && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {puzzle.choices.map((choice) => (
              <button
                key={`${index}-${choice}`}
                type="button"
                onClick={() => answer(choice)}
                aria-label={`Answer ${choice}`}
                className="hw-focus min-h-12 rounded-xl border border-edge bg-panel/60 font-mono text-lg font-medium text-slate-100 transition-colors hover:border-signal-500/40 active:scale-[0.98]"
              >
                {choice}
              </button>
            ))}
          </div>
          <p className="mt-2 min-h-4 text-center text-[11px] text-slate-600" aria-live="polite">
            {lastResult === 'wrong' ? `That one followed: ${puzzle.rule}.` : lastResult === 'correct' ? 'Right — next series.' : ''}
          </p>
        </>
      )}

      {(phase === 'idle' || phase === 'done') && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Best <span className="font-mono text-signal-300">{best}</span> of {ROUND_SIZE}
          </p>
          <Button size="sm" variant="primary" onClick={start}>
            {phase === 'done' ? 'Play again' : 'Start round'}
          </Button>
        </div>
      )}
    </div>
  );
}
