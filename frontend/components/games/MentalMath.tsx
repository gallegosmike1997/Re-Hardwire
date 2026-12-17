'use client';

import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui';
import { getStorage, setStorage } from '@/lib/storage';

const BEST_KEY = 're-hardwire-game-best-math';
const ROUND_SECONDS = 60;

interface Question {
  text: string;
  answer: number;
  choices: number[];
}

function randInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function shuffle(numbers: number[]): number[] {
  const copy = [...numbers];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Difficulty ramps with the correct-answer streak within the round. */
function makeQuestion(correctSoFar: number): Question {
  let text: string;
  let answer: number;
  if (correctSoFar < 8) {
    const a = randInt(2, 14);
    const b = randInt(2, 14);
    if (Math.random() < 0.6) {
      text = `${a} + ${b}`;
      answer = a + b;
    } else {
      const big = Math.max(a, b);
      const small = Math.min(a, b);
      text = `${big} − ${small}`;
      answer = big - small;
    }
  } else if (correctSoFar < 20) {
    const roll = Math.random();
    if (roll < 0.4) {
      const a = randInt(2, 9);
      const b = randInt(2, 9);
      text = `${a} × ${b}`;
      answer = a * b;
    } else if (roll < 0.7) {
      const a = randInt(15, 60);
      const b = randInt(5, a - 1);
      text = `${a} − ${b}`;
      answer = a - b;
    } else {
      const a = randInt(15, 60);
      const b = randInt(10, 40);
      text = `${a} + ${b}`;
      answer = a + b;
    }
  } else {
    const roll = Math.random();
    if (roll < 0.5) {
      const a = randInt(6, 12);
      const b = randInt(6, 12);
      text = `${a} × ${b}`;
      answer = a * b;
    } else if (roll < 0.75) {
      const a = randInt(40, 99);
      const b = randInt(20, 59);
      text = `${a} + ${b}`;
      answer = a + b;
    } else {
      const a = randInt(50, 120);
      const b = randInt(15, 45);
      text = `${a} − ${b}`;
      answer = a - b;
    }
  }
  const choices = new Set<number>([answer]);
  while (choices.size < 4) {
    choices.add(answer + randInt(-9, 9) || answer + 1);
  }
  return { text, answer, choices: shuffle([...choices]) };
}

/**
 * Mental math sprint: sixty seconds of arithmetic with four choices, getting
 * harder as the streak builds. Tap the answer; the best round stays on this
 * device.
 */
export function MentalMath() {
  const [phase, setPhase] = useState<'idle' | 'running' | 'done'>('idle');
  const [question, setQuestion] = useState<Question>(() => makeQuestion(0));
  const [secondsLeft, setSecondsLeft] = useState(ROUND_SECONDS);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [misses, setMisses] = useState(0);
  const [best, setBest] = useState(0);
  const [lastResult, setLastResult] = useState<'correct' | 'wrong' | null>(null);
  const scoreRef = useRef(0);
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
    scoreRef.current = 0;
    setSecondsLeft(ROUND_SECONDS);
    setScore(0);
    setStreak(0);
    setMisses(0);
    setLastResult(null);
    setQuestion(makeQuestion(0));
    setPhase('running');
  };

  const answer = (choice: number) => {
    if (phase !== 'running') return;
    if (choice === question.answer) {
      scoreRef.current += 1;
      setScore(scoreRef.current);
      setStreak((current) => current + 1);
      setLastResult('correct');
    } else {
      setMisses((current) => current + 1);
      setStreak(0);
      setLastResult('wrong');
    }
    setQuestion(makeQuestion(scoreRef.current));
  };

  return (
    <div>
      {phase === 'running' && (
        <div className="mb-4 flex items-center justify-between text-xs text-slate-500">
          <span>
            Score <span className="font-mono text-signal-300">{score}</span>
            <span className="ml-2">Streak <span className="font-mono text-slate-300">{streak}</span></span>
          </span>
          <span className="font-mono text-slate-300">{secondsLeft}s</span>
        </div>
      )}

      <div className="grid min-h-36 place-items-center rounded-2xl border border-edge bg-panel/50 p-6">
        {phase === 'running' ? (
          <p className="text-center font-mono text-4xl font-semibold tracking-tight text-slate-100">
            {question.text} = ?
          </p>
        ) : (
          <p className="max-w-xs text-center text-sm leading-relaxed text-slate-400">
            {phase === 'idle'
              ? 'Sixty seconds of quick arithmetic. It gets harder as your streak grows — tap the right answer.'
              : `Time. ${score} correct, ${misses} missed.${score >= best && score > 0 ? ' New personal best.' : ''}`}
          </p>
        )}
      </div>

      {phase === 'running' && (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {question.choices.map((choice) => (
              <button
                key={`${question.text}-${choice}`}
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
            {lastResult === 'correct' ? 'Right — next one.' : lastResult === 'wrong' ? 'Missed it. Streak reset.' : ''}
          </p>
        </>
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
