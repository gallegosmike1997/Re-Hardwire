'use client';

import { GoNoGo } from '@/components/games/GoNoGo';
import { MentalMath } from '@/components/games/MentalMath';
import { NBack } from '@/components/games/NBack';
import { NumberSeries } from '@/components/games/NumberSeries';
import { SimonSequence } from '@/components/games/SimonSequence';
import { StroopChallenge } from '@/components/games/StroopChallenge';
import { VisualSearch } from '@/components/games/VisualSearch';
import { CrisisBar } from '@/components/safety/CrisisBar';
import { Card, Icon } from '@/components/ui';

/**
 * Mind games: short cognitive teasers for focus and attention. Scores stay on
 * this device; there is no leaderboard and nothing is sent anywhere.
 */
export default function GamesPage() {
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4 px-1">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl border border-signal-400/20 bg-gradient-to-br from-signal-500/15 to-pulse-500/10 text-signal-300 shadow-[0_10px_34px_-22px_rgba(34,211,238,0.7)]">
            <Icon name="play" size={20} />
          </span>
          <div>
            <p className="hw-label">A short workout for attention</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-100 sm:text-3xl">Mind games</h1>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-400">
              Small cognitive teasers — memory, focus, and impulse control. Best scores stay on this
              device; there is no leaderboard and nothing to compete against but your own last round.
            </p>
          </div>
        </div>
      </header>

      <CrisisBar />

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card className="hw-panel" aria-label="Simon sequence">
          <div className="mb-4 flex items-center gap-3 border-b border-edge px-1 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
              <Icon name="loop" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Simon sequence</h2>
              <p className="text-xs text-slate-500">Watch the pattern, repeat it, one more each round.</p>
            </div>
          </div>
          <SimonSequence />
        </Card>

        <Card className="hw-panel" aria-label="Stroop challenge">
          <div className="mb-4 flex items-center gap-3 border-b border-edge px-1 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
              <Icon name="activity" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Stroop challenge</h2>
              <p className="text-xs text-slate-500">Name the ink, ignore the word, beat the clock.</p>
            </div>
          </div>
          <StroopChallenge />
        </Card>

        <Card className="hw-panel" aria-label="N-back working memory">
          <div className="mb-4 flex items-center gap-3 border-b border-edge px-1 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
              <Icon name="loop" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">N-back</h2>
              <p className="text-xs text-slate-500">Match the letter with the one N steps back.</p>
            </div>
          </div>
          <NBack />
        </Card>

        <Card className="hw-panel" aria-label="Mental math sprint">
          <div className="mb-4 flex items-center gap-3 border-b border-edge px-1 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
              <Icon name="check" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Mental math sprint</h2>
              <p className="text-xs text-slate-500">Sixty seconds of arithmetic that ramps with your streak.</p>
            </div>
          </div>
          <MentalMath />
        </Card>

        <Card className="hw-panel" aria-label="Number series">
          <div className="mb-4 flex items-center gap-3 border-b border-edge px-1 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
              <Icon name="code" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Number series</h2>
              <p className="text-xs text-slate-500">Find the rule behind five numbers, pick the sixth.</p>
            </div>
          </div>
          <NumberSeries />
        </Card>

        <Card className="hw-panel" aria-label="Go / no-go">
          <div className="mb-4 flex items-center gap-3 border-b border-edge px-1 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
              <Icon name="stop" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Go / no-go</h2>
              <p className="text-xs text-slate-500">Tap the green fast; keep still on the red.</p>
            </div>
          </div>
          <GoNoGo />
        </Card>

        <Card className="hw-panel" aria-label="Visual search">
          <div className="mb-4 flex items-center gap-3 border-b border-edge px-1 pb-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
              <Icon name="flask" size={17} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Visual search</h2>
              <p className="text-xs text-slate-500">One dot is different — find it before the field grows.</p>
            </div>
          </div>
          <VisualSearch />
        </Card>
      </div>

      <p className="text-[11px] leading-relaxed text-slate-600">
        These are casual attention exercises, not cognitive assessments — a low score on a hard day is
        data, not a diagnosis.
      </p>
    </div>
  );
}
