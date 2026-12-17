'use client';

import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui';

/** Breath cycle in seconds: gentle 4-2-6 pace (inhale, hold, exhale). */
const CYCLE = [
  { label: 'Breathe in', seconds: 4, from: 0.55, to: 1 },
  { label: 'Hold', seconds: 2, from: 1, to: 1 },
  { label: 'Breathe out', seconds: 6, from: 1, to: 0.55 },
];
const TOTAL_SECONDS = CYCLE.reduce((sum, phase) => sum + phase.seconds, 0);
const TICK_MS = 100;
/** How far (px) from the orb's edge still counts as following it. */
const BAND_PX = 26;
/** Size of the square practice area and the orb at full scale. */
const AREA_PX = 280;
const ORB_RADIUS_PX = 64;

function scaleAt(elapsedSeconds: number): number {
  let remaining = ((elapsedSeconds % TOTAL_SECONDS) + TOTAL_SECONDS) % TOTAL_SECONDS;
  for (const phase of CYCLE) {
    if (remaining < phase.seconds) {
      const progress = remaining / phase.seconds;
      return phase.from + (phase.to - phase.from) * progress;
    }
    remaining -= phase.seconds;
  }
  return CYCLE[0].from;
}

function phaseLabel(elapsedSeconds: number): string {
  let remaining = ((elapsedSeconds % TOTAL_SECONDS) + TOTAL_SECONDS) % TOTAL_SECONDS;
  for (const phase of CYCLE) {
    if (remaining < phase.seconds) return phase.label;
    remaining -= phase.seconds;
  }
  return CYCLE[0].label;
}

interface TrailState {
  running: boolean;
  elapsed: number;
  pointer: { x: number; y: number } | null;
}

/**
 * Breath-dot trail: an orb breathes on a slow 4-2-6 pace and the user follows
 * its edge with a finger or cursor. A soft sync meter reflects how long the
 * pointer stayed in the band around the orb's edge. The orb keeps its slow
 * pace on purpose; quiet mode softens the glow around it.
 */
export function BreathTrail({ quietMode }: { quietMode: boolean }) {
  const areaRef = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<TrailState>({ running: false, elapsed: 0, pointer: null });
  const [inBandTicks, setInBandTicks] = useState(0);
  const [totalTicks, setTotalTicks] = useState(0);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const elapsedRef = useRef(0);

  useEffect(() => {
    if (!state.running) return;
    const timer = setInterval(() => {
      elapsedRef.current += TICK_MS / 1000;
      const scale = scaleAt(elapsedRef.current);
      const radius = ORB_RADIUS_PX * scale;
      const pointer = pointerRef.current;
      let inBand = false;
      if (pointer) {
        const dx = pointer.x - AREA_PX / 2;
        const dy = pointer.y - AREA_PX / 2;
        inBand = Math.abs(Math.hypot(dx, dy) - radius) <= BAND_PX;
      }
      setState({ running: true, elapsed: elapsedRef.current, pointer });
      setTotalTicks((ticks) => ticks + 1);
      if (inBand) setInBandTicks((ticks) => ticks + 1);
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [state.running]);

  const scale = state.running ? scaleAt(state.elapsed) : 0.55;
  const sync = totalTicks > 0 ? Math.round((inBandTicks / totalTicks) * 100) : 0;

  const trackPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = areaRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((event.clientX - rect.left) / rect.width) * AREA_PX;
    const y = ((event.clientY - rect.top) / rect.height) * AREA_PX;
    pointerRef.current = { x, y };
  };

  const toggle = () => {
    if (state.running) {
      setState((current) => ({ ...current, running: false }));
    } else {
      pointerRef.current = null;
      setState({ running: true, elapsed: elapsedRef.current, pointer: null });
    }
  };

  const reset = () => {
    elapsedRef.current = 0;
    pointerRef.current = null;
    setState({ running: false, elapsed: 0, pointer: null });
    setInBandTicks(0);
    setTotalTicks(0);
  };

  return (
    <div>
      <div
        ref={areaRef}
        onPointerDown={trackPointer}
        onPointerMove={trackPointer}
        onPointerLeave={() => {
          pointerRef.current = null;
        }}
        className="relative mx-auto aspect-square w-full max-w-[280px] touch-none rounded-2xl border border-edge bg-panel/50"
        aria-label="Breathing orb practice area. Follow the edge of the orb with a finger or cursor as it breathes."
      >
        <div
          aria-hidden="true"
          className={[
            'absolute rounded-full bg-gradient-to-br from-signal-400/50 to-pulse-500/35',
            quietMode ? '' : 'shadow-[0_0_44px_-6px_rgba(34,211,238,0.55)]',
          ].join(' ')}
          style={{
            width: ORB_RADIUS_PX * 2,
            height: ORB_RADIUS_PX * 2,
            left: AREA_PX / 2 - ORB_RADIUS_PX,
            top: AREA_PX / 2 - ORB_RADIUS_PX,
            transform: `scale(${scale})`,
            transition: 'transform 100ms linear, box-shadow 300ms ease',
          }}
        />
        <p className="absolute inset-x-0 bottom-3 text-center font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">
          {state.running ? phaseLabel(state.elapsed) : 'Press start, then follow the orb'}
        </p>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
          <span aria-hidden="true">Follow sync</span>
          <span className="font-mono text-signal-300">{totalTicks > 0 ? `${sync}%` : '—'}</span>
        </div>
        <div
          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-panelsoft"
          role="progressbar"
          aria-label="Time spent following the orb"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={sync}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-signal-500 to-pulse-500 transition-[width] duration-300"
            style={{ width: `${sync}%` }}
          />
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
          Practice, not a score — wandering off the edge is part of the exercise.
        </p>
      </div>

      <div className="mt-3 flex gap-2">
        <Button size="sm" variant="primary" onClick={toggle}>
          {state.running ? 'Pause' : totalTicks > 0 ? 'Resume' : 'Start'}
        </Button>
        <Button size="sm" variant="ghost" onClick={reset} disabled={totalTicks === 0 && !state.running}>
          Reset
        </Button>
      </div>
    </div>
  );
}
