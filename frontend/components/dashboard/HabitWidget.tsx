'use client';

import { useEffect, useMemo } from 'react';
import Link from 'next/link';

import { Badge, Card, Icon } from '@/components/ui';
import { formatTime12, hhmmToMinutes, occursOnDay, todayKey, weekdayOf, buildDaySchedule, findNextUp } from '@/lib/habitSchedule';
import { useHabitStore } from '@/state/useHabitStore';

/** Longest run of consecutive days (ending today, or yesterday when today
 *  has no completion yet) with at least one habit completed. Frozen days
 *  bridge the streak without adding to it. */
function currentStreak(completions: string[], freezeDays: string[]): number {
  const done = new Set(completions);
  const frozen = new Set(freezeDays);
  const cursor = new Date();
  if (!done.has(todayKey(cursor)) && !frozen.has(todayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  for (let guard = 0; guard < 400; guard += 1) {
    const key = todayKey(cursor);
    if (frozen.has(key)) {
      cursor.setDate(cursor.getDate() - 1);
      continue;
    }
    if (!done.has(key)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/**
 * Dashboard surface for the habit builder: today's due habits with quick
 * completion toggles, a progress bar, the current streak and the next
 * scheduled item. Mirrors the habits page state without duplicating its
 * forms; everything stays on this device.
 */
export function HabitWidget() {
  const hydrate = useHabitStore((state) => state.hydrate);
  const isHydrated = useHabitStore((state) => state.isHydrated);
  const habits = useHabitStore((state) => state.habits);
  const blocks = useHabitStore((state) => state.blocks);
  const toggleCompletion = useHabitStore((state) => state.toggleCompletion);
  const freezeDays = useHabitStore((state) => state.freezeDays);
  const toggleFreeze = useHabitStore((state) => state.toggleFreeze);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const today = todayKey();
  const due = useMemo(
    () => habits.filter((habit) => !habit.archived && occursOnDay(habit.days, weekdayOf(new Date()))),
    [habits],
  );
  const doneCount = due.filter((habit) => habit.completions.includes(today)).length;
  const allCompletions = useMemo(
    () => habits.flatMap((habit) => habit.completions),
    [habits],
  );
  const streak = useMemo(() => currentStreak(allCompletions, freezeDays), [allCompletions, freezeDays]);
  const frozenToday = freezeDays.includes(today);
  const nextUp = useMemo(() => {
    const now = new Date();
    const items = buildDaySchedule(habits, blocks, now);
    return findNextUp(items, now.getHours() * 60 + now.getMinutes());
  }, [habits, blocks]);

  return (
    <Card
      title="Today's habits"
      subtitle={
        due.length > 0
          ? doneCount === due.length
            ? 'All done for today - that is how routines rebuild.'
            : `${doneCount} of ${due.length} done so far today.`
          : 'Small routines, kept on this device.'
      }
      action={(
        <Link
          href="/habits"
          className="hw-focus inline-flex items-center gap-1.5 rounded-lg border border-edgesoft px-2.5 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:border-signal-500/40 hover:text-signal-300"
        >
          Habit builder <Icon name="chevron" size={13} />
        </Link>
      )}
    >
      {!isHydrated ? (
        <div className="h-24 animate-pulse rounded-xl bg-panelsoft" aria-hidden="true" />
      ) : due.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-md text-xs leading-relaxed text-slate-500">
            Name one routine that costs you the most, give it a cue, and the coach helps you
            shape a healthier replacement onto a schedule.
          </p>
          <Link
            href="/habits"
            className="hw-focus inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-signal-500 px-3.5 py-2 text-xs font-semibold text-void shadow-glow transition-colors hover:bg-signal-400"
          >
            <Icon name="loop" size={14} />
            Start with one habit
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          <div
            className="h-1.5 overflow-hidden rounded-full bg-panelsoft"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={due.length}
            aria-valuenow={doneCount}
            aria-label="Habits completed today"
          >
            <div
              className={[
                'h-full rounded-full transition-[width] duration-500',
                doneCount === due.length
                  ? 'bg-win shadow-[0_0_10px_rgba(74,222,128,0.5)]'
                  : 'bg-gradient-to-r from-signal-500 to-pulse-500',
              ].join(' ')}
              style={{ width: `${Math.round((doneCount / due.length) * 100)}%` }}
            />
          </div>

          <ul className="space-y-1">
            {due.slice(0, 6).map((habit) => {
              const done = habit.completions.includes(today);
              return (
                <li key={habit.id} className="flex items-center gap-2.5">
                  <button
                    type="button"
                    aria-pressed={done}
                    aria-label={done ? `Mark ${habit.name} as not done today` : `Mark ${habit.name} as done today`}
                    onClick={() => toggleCompletion(habit.id, today)}
                    className={[
                      'hw-focus grid h-7 w-7 shrink-0 place-items-center rounded-full border transition-colors',
                      done
                        ? 'border-signal-400/70 bg-signal-500/20 text-signal-300'
                        : 'border-edge bg-panel/60 text-slate-600 hover:border-signal-500/50 hover:text-signal-300',
                    ].join(' ')}
                  >
                    <Icon name="check" size={13} />
                  </button>
                  <p className={[
                    'min-w-0 flex-1 truncate text-sm',
                    done ? 'text-slate-500 line-through' : 'text-slate-200',
                  ].join(' ')}>
                    {habit.name}
                  </p>
                  {habit.time && (
                    <span className="shrink-0 font-mono text-[10px] text-slate-600">{formatTime12(habit.time)}</span>
                  )}
                </li>
              );
            })}
          </ul>
          {due.length > 6 && (
            <Link href="/habits" className="hw-focus inline-block text-xs font-medium text-signal-300 hover:text-signal-200">
              {due.length - 6} more on the habit builder
            </Link>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {streak >= 2 && <Badge tone="win">{streak}-day streak</Badge>}
            {frozenToday && <Badge tone="neutral">Today frozen</Badge>}
            {due.length > 0 && doneCount < due.length && !frozenToday && (
              <button
                type="button"
                onClick={() => toggleFreeze(today)}
                className="hw-focus rounded-md border border-edgesoft px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500 transition-colors hover:border-signal-500/40 hover:text-signal-300"
              >
                Freeze today
              </button>
            )}
            {nextUp && hhmmToMinutes(nextUp.time) !== null && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-signal-500/25 bg-signal-500/[0.07] px-2 py-0.5 text-[11px] text-signal-200">
                <span className="hw-orb h-1.5 w-1.5" aria-hidden="true"><span className="hw-orb-core h-1.5 w-1.5" /></span>
                Next: {nextUp.label} at {formatTime12(nextUp.time)}
              </span>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
