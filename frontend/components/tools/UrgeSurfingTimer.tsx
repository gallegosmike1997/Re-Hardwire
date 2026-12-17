'use client';

import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui';

const DURATIONS = [60, 120, 300];

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

export function UrgeSurfingTimer() {
  const [duration, setDuration] = useState(DURATIONS[0]);
  const [secondsLeft, setSecondsLeft] = useState(DURATIONS[0]);
  const [isRunning, setIsRunning] = useState(false);
  const deadline = useRef(0);

  useEffect(() => {
    if (!isRunning) return undefined;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0) setIsRunning(false);
    };
    const interval = window.setInterval(tick, 250);
    tick();
    return () => window.clearInterval(interval);
  }, [isRunning]);

  const start = () => {
    deadline.current = Date.now() + secondsLeft * 1000;
    setIsRunning(true);
  };

  const pause = () => {
    setSecondsLeft(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)));
    setIsRunning(false);
  };

  const reset = () => {
    setIsRunning(false);
    deadline.current = 0;
    setSecondsLeft(duration);
  };

  const chooseDuration = (nextDuration: number) => {
    setDuration(nextDuration);
    setSecondsLeft(nextDuration);
  };

  return (
    <div className="mt-5 max-w-xl rounded-xl border border-signal-500/25 bg-signal-500/[0.05] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-200">Optional urge-wave timer</p>
          <p className="mt-1 text-xs text-slate-500">Pause, reset, or stop whenever you want.</p>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          Length
          <select
            value={duration}
            disabled={isRunning}
            onChange={(event) => chooseDuration(Number(event.target.value))}
            className="hw-focus rounded-lg border border-edge bg-panel px-2 py-1.5 text-slate-200 disabled:opacity-50"
          >
            <option value={60}>1 minute</option>
            <option value={120}>2 minutes</option>
            <option value={300}>5 minutes</option>
          </select>
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <p role="timer" aria-label={`${formatTime(secondsLeft)} remaining`} className="font-mono text-2xl tabular-nums text-signal-200">
          {formatTime(secondsLeft)}
        </p>
        <div className="flex flex-wrap gap-2">
          {isRunning ? (
            <Button size="sm" variant="secondary" onClick={pause}>Pause</Button>
          ) : (
            <Button size="sm" variant="primary" onClick={start} disabled={secondsLeft === 0}>Start</Button>
          )}
          <Button size="sm" variant="ghost" onClick={reset}>Reset</Button>
        </div>
      </div>
      <div
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-panelsoft"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={duration}
        aria-valuenow={duration - secondsLeft}
        aria-label="Urge-wave timer progress"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-signal-400 to-pulse-400 transition-[width] duration-300"
          style={{ width: `${((duration - secondsLeft) / duration) * 100}%` }}
        />
      </div>
      {secondsLeft === 0 && <p role="status" className="mt-2 text-xs text-slate-400">Timer finished. You can stop here or continue at your own pace.</p>}
    </div>
  );
}
