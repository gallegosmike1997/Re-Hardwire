'use client';

import { useEffect, useState } from 'react';

import { BubblePop } from '@/components/fidget/BubblePop';
import { BreathTrail } from '@/components/fidget/BreathTrail';
import { ColorMixer } from '@/components/fidget/ColorMixer';
import { FlipCounter } from '@/components/fidget/FlipCounter';
import { StressBall } from '@/components/fidget/StressBall';
import { WorryStone } from '@/components/fidget/WorryStone';
import { ZenGarden } from '@/components/fidget/ZenGarden';
import { CrisisBar } from '@/components/safety/CrisisBar';
import { Card, Icon } from '@/components/ui';
import { getStorage, setStorage } from '@/lib/storage';
import { useProfileStore } from '@/state/useProfileStore';

const HAPTICS_KEY = 're-hardwire-fidget-haptics';

/**
 * Fidget space: quiet, self-contained sensory tools. Nothing here is stored
 * or sent anywhere; each widget is a small local interaction for busy hands
 * and a racing mind.
 */
export default function FidgetPage() {
  const quietMode = useProfileStore((state) => state.ui.quietMode);
  const [haptics, setHaptics] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- storage is client-only; default-off on the server render
    setHaptics(getStorage<boolean>(HAPTICS_KEY) === true);
  }, []);

  const toggleHaptics = () => {
    setHaptics((current) => {
      const next = !current;
      setStorage(HAPTICS_KEY, next);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4 px-1">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl border border-signal-400/20 bg-gradient-to-br from-signal-500/15 to-pulse-500/10 text-signal-300 shadow-[0_10px_34px_-22px_rgba(34,211,238,0.7)]">
            <Icon name="sparkle" size={20} />
          </span>
          <div>
            <p className="hw-label">Busy hands, quieter head</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-100 sm:text-3xl">Fidget space</h1>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-400">
              Small sensory tools for restless moments. Everything runs on this device — nothing is
              saved, scored, or sent anywhere.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={haptics}
          onClick={toggleHaptics}
          className={[
            'hw-focus inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors',
            haptics
              ? 'border-signal-500/50 bg-signal-500/10 text-signal-300'
              : 'border-edge bg-panel/60 text-slate-500',
          ].join(' ')}
        >
          <Icon name="activity" size={13} />
          Haptics {haptics ? 'on' : 'off'}
        </button>
      </header>

      <CrisisBar />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card className="hw-panel" aria-label="Bubble pop">
          <div className="mb-4 flex items-center gap-3 border-b border-edge px-1 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
              <Icon name="sparkle" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Bubble pop</h2>
              <p className="text-xs text-slate-500">Tap the sheet down to nothing, then refill it.</p>
            </div>
          </div>
          <BubblePop haptics={haptics} />
        </Card>

        <Card className="hw-panel" aria-label="Breath trail">
          <div className="mb-4 flex items-center gap-3 border-b border-edge px-1 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
              <Icon name="refresh" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Breath trail</h2>
              <p className="text-xs text-slate-500">Follow the orb&apos;s edge as it breathes, 4-2-6.</p>
            </div>
          </div>
          <BreathTrail quietMode={quietMode} />
        </Card>

        <Card className="hw-panel" aria-label="Worry stone">
          <div className="mb-4 flex items-center gap-3 border-b border-edge px-1 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
              <Icon name="moon" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Worry stone</h2>
              <p className="text-xs text-slate-500">Rub it smooth, then set the worry down with it.</p>
            </div>
          </div>
          <WorryStone haptics={haptics} />
        </Card>

        <Card className="hw-panel" aria-label="Zen garden">
          <div className="mb-4 flex items-center gap-3 border-b border-edge px-1 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
              <Icon name="route" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Zen garden</h2>
              <p className="text-xs text-slate-500">Rake slow lines into the sand, then smooth it flat.</p>
            </div>
          </div>
          <ZenGarden />
        </Card>

        <Card className="hw-panel" aria-label="Stress ball">
          <div className="mb-4 flex items-center gap-3 border-b border-edge px-1 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
              <Icon name="activity" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Stress ball</h2>
              <p className="text-xs text-slate-500">Squeeze on the inhale, let go on the exhale.</p>
            </div>
          </div>
          <StressBall haptics={haptics} />
        </Card>

        <Card className="hw-panel" aria-label="Flip counter">
          <div className="mb-4 flex items-center gap-3 border-b border-edge px-1 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
              <Icon name="clock" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Flip counter</h2>
              <p className="text-xs text-slate-500">A pocket tally for breaths, reps, or waiting-out an urge.</p>
            </div>
          </div>
          <FlipCounter haptics={haptics} />
        </Card>

        <Card className="hw-panel" aria-label="Color mixer">
          <div className="mb-4 flex items-center gap-3 border-b border-edge px-1 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
              <Icon name="sparkle" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Color mixer</h2>
              <p className="text-xs text-slate-500">Drag ribbons of light across the pad and watch them fade.</p>
            </div>
          </div>
          <ColorMixer />
        </Card>
      </div>

      <p className="text-[11px] leading-relaxed text-slate-600">
        The orb keeps its slow pace on purpose — it is the exercise, not decoration. Quiet mode in
        Settings softens glows and stops the app&apos;s decorative motion. Fidget tools are self-guided
        support, not a treatment for anything.
      </p>
    </div>
  );
}
