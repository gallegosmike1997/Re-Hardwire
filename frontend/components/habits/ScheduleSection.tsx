'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';

import { Badge, Button, Card, Icon, Input } from '@/components/ui';
import { Select } from '@/components/ui/Select';
import {
  buildDaySchedule,
  formatTime12,
  hhmmToMinutes,
  offsetLabel,
  todayKey,
  type ScheduleItem,
} from '@/lib/habitSchedule';
import { dayListLabel } from '@/lib/habitCoach';
import { useHabitStore, type Weekday } from '@/state/useHabitStore';

const TICK_MS = 20_000;
/** How long after the scheduled time an alert can still fire. */
const ALERT_WINDOW_MIN = 45;
const SNOOZE_MIN = 10;

const WEEKDAY_CHIPS: Array<{ day: Weekday; short: string }> = [
  { day: 0, short: 'S' },
  { day: 1, short: 'M' },
  { day: 2, short: 'T' },
  { day: 3, short: 'W' },
  { day: 4, short: 'T' },
  { day: 5, short: 'F' },
  { day: 6, short: 'S' },
];

const DURATION_OPTIONS = [
  { value: '15', label: '15 min' },
  { value: '30', label: '30 min' },
  { value: '45', label: '45 min' },
  { value: '60', label: '1 hour' },
  { value: '90', label: '90 min' },
  { value: '120', label: '2 hours' },
];

interface ActiveAlert {
  item: ScheduleItem;
  key: string;
}

interface SnoozedAlert {
  item: ScheduleItem;
  key: string;
  fireAtMin: number;
}

function alertKey(item: ScheduleItem, day: string): string {
  return `${item.id}:${day}:${item.time}`;
}

function notifySystem(item: ScheduleItem) {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification('Re-Hardwire reminder', {
      body: `${formatTime12(item.time)} - ${item.label}${item.sub ? `. ${item.sub}` : ''}`,
      tag: alertKey(item, todayKey()),
    });
  } catch {
    // Notification construction can fail on some platforms; the in-app alert still shows.
  }
}

/**
 * Today's schedule with a timeline, time-management nudge and the alert
 * engine: habits and blocks with a time fire an in-app alert (and a system
 * notification when permitted) once per day when their time arrives.
 */
export function ScheduleSection() {
  const habits = useHabitStore((state) => state.habits);
  const blocks = useHabitStore((state) => state.blocks);
  const alertsEnabled = useHabitStore((state) => state.alertsEnabled);
  const setAlertsEnabled = useHabitStore((state) => state.setAlertsEnabled);
  const notifiedKeys = useHabitStore((state) => state.notifiedKeys);
  const markNotified = useHabitStore((state) => state.markNotified);
  const toggleCompletion = useHabitStore((state) => state.toggleCompletion);
  const addBlock = useHabitStore((state) => state.addBlock);
  const removeBlock = useHabitStore((state) => state.removeBlock);

  const [now, setNow] = useState<Date | null>(null);
  const [alert, setAlert] = useState<ActiveAlert | null>(null);
  const [snoozed, setSnoozed] = useState<SnoozedAlert[]>([]);
  const [permission, setPermission] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('unsupported');
  const [blockFormOpen, setBlockFormOpen] = useState(false);
  const [blockLabel, setBlockLabel] = useState('');
  const [blockTime, setBlockTime] = useState('');
  const [blockDuration, setBlockDuration] = useState('30');
  const [blockDays, setBlockDays] = useState<Weekday[]>([]);
  const [blockError, setBlockError] = useState('');

  // Clock: start client-side so server and client renders agree.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPermission(Notification.permission);
  }, []);

  // Alert engine: fires each scheduled item once per day when its time arrives.
  useEffect(() => {
    if (!now) return;
    const day = todayKey(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();

    // Re-show snoozed alerts when their wait is over.
    const due = snoozed.filter((entry) => entry.fireAtMin <= nowMin);
    if (due.length) {
      const shown = due[due.length - 1];
      // eslint-disable-next-line react-hooks/set-state-in-effect -- timer tick is the event that fires the alert
      setSnoozed((current) => current.filter((entry) => !due.includes(entry)));
      setAlert({ item: shown.item, key: shown.key });
      return;
    }

    if (!alertsEnabled || alert) return;
    const snoozedKeys = new Set(snoozed.map((entry) => entry.key));
    const items = buildDaySchedule(habits, blocks, now);
    for (const item of items) {
      const start = hhmmToMinutes(item.time);
      if (start === null) continue;
      if (nowMin < start || nowMin > start + ALERT_WINDOW_MIN) continue;
      const key = alertKey(item, day);
      if (notifiedKeys.includes(key) || snoozedKeys.has(key)) continue;
      markNotified(key);
      setAlert({ item, key });
      notifySystem(item);
      break;
    }
  }, [now, habits, blocks, alert, alertsEnabled, notifiedKeys, snoozed, markNotified]);

  const today = now ?? new Date();
  const nowMinutes = today.getHours() * 60 + today.getMinutes();
  const items = buildDaySchedule(habits, blocks, today);
  const scheduledHabits = items.filter((item) => item.kind === 'habit');
  const doneCount = scheduledHabits.filter((item) => {
    const habit = habits.find((entry) => entry.id === item.habitId);
    return habit?.completions.includes(todayKey(today)) ?? false;
  }).length;
  const unscheduled = habits.filter((habit) => !habit.archived && !habit.time).length;
  const nextUp = items.find((item) => {
    const start = hhmmToMinutes(item.time);
    return start !== null && start + item.durationMin >= nowMinutes;
  });

  const requestPermission = async () => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
    } catch {
      setPermission('denied');
    }
  };

  const snooze = () => {
    if (!alert) return;
    const fireAt = Math.min(nowMinutes + SNOOZE_MIN, 23 * 60 + 59);
    setSnoozed((current) => [...current, { item: alert.item, key: alert.key, fireAtMin: fireAt }]);
    setAlert(null);
  };

  const markDoneAndClose = () => {
    if (alert?.item.habitId) toggleCompletion(alert.item.habitId, todayKey(today));
    setAlert(null);
  };

  const submitBlock = (event: FormEvent) => {
    event.preventDefault();
    if (!blockLabel.trim() || hhmmToMinutes(blockTime) === null) {
      setBlockError('A label and a start time are needed.');
      return;
    }
    addBlock({
      label: blockLabel.trim(),
      time: blockTime,
      durationMin: Number(blockDuration) || 30,
      days: blockDays,
    });
    setBlockLabel('');
    setBlockTime('');
    setBlockDays([]);
    setBlockError('');
    setBlockFormOpen(false);
  };

  const toggleBlockDay = (day: Weekday) => {
    setBlockDays((current) => (current.includes(day)
      ? current.filter((entry) => entry !== day)
      : [...current, day]));
  };

  return (
    <Card className="hw-panel" aria-label="Schedule and time">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
            <Icon name="clock" size={17} />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Schedule &amp; time</h2>
            <p className="text-xs text-slate-500">
              {today.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
              {' - '}{doneCount}/{scheduledHabits.length} habits done so far
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {permission === 'default' && (
            <Button size="sm" variant="secondary" onClick={() => void requestPermission()}>
              <Icon name="bell" size={14} />
              System alerts
            </Button>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={alertsEnabled}
            onClick={() => setAlertsEnabled(!alertsEnabled)}
            className={[
              'hw-focus inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors',
              alertsEnabled
                ? 'border-signal-500/50 bg-signal-500/10 text-signal-300'
                : 'border-edge bg-panel/60 text-slate-500',
            ].join(' ')}
          >
            <Icon name="bell" size={13} />
            Alerts {alertsEnabled ? 'on' : 'off'}
          </button>
          {blockFormOpen ? (
            <Button size="sm" variant="ghost" onClick={() => setBlockFormOpen(false)}>Close</Button>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setBlockFormOpen(true)}>
              <Icon name="check" size={14} />
              Add time block
            </Button>
          )}
        </div>
      </div>

      {blockFormOpen && (
        <form onSubmit={submitBlock} className="grid gap-3 border-b border-edge px-5 py-4 sm:grid-cols-2" aria-label="Time block form">
          <label className="grid gap-1.5 text-xs text-slate-400">
            What are you doing?
            <Input
              value={blockLabel}
              onChange={(event) => setBlockLabel(event.target.value)}
              placeholder="Deep work / gym / wind-down"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5 text-xs text-slate-400">
              Start
              <Input
                type="time"
                value={blockTime}
                onChange={(event) => setBlockTime(event.target.value)}
              />
            </label>
            <label className="grid gap-1.5 text-xs text-slate-400">
              Length
              <Select
                value={blockDuration}
                onChange={(value) => setBlockDuration(value)}
                options={DURATION_OPTIONS}
                label="Length"
              />
            </label>
          </div>
          <div className="grid gap-1.5 text-xs text-slate-400 sm:col-span-2">
            Days (none = every day)
            <div className="flex gap-1.5" role="group" aria-label="Days of the week">
              {WEEKDAY_CHIPS.map((chip, index) => (
                <button
                  key={`${chip.day}-${index}`}
                  type="button"
                  aria-pressed={blockDays.includes(chip.day)}
                  onClick={() => toggleBlockDay(chip.day)}
                  className={[
                    'hw-focus h-9 w-9 rounded-lg border font-mono text-xs transition-colors',
                    blockDays.includes(chip.day)
                      ? 'border-signal-500/60 bg-signal-500/15 text-signal-300'
                      : 'border-edge bg-panel/60 text-slate-500 hover:text-slate-200',
                  ].join(' ')}
                >
                  {chip.short}
                </button>
              ))}
            </div>
          </div>
          {blockError && <p role="alert" className="text-xs text-alarm sm:col-span-2">{blockError}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" variant="primary" size="sm">Add block</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setBlockFormOpen(false)}>Cancel</Button>
          </div>
        </form>
      )}

      <div className="px-5 py-4">
        {nextUp && (
          <div className="mb-4 flex items-center gap-3 rounded-xl border border-signal-500/25 bg-signal-500/[0.07] px-4 py-3">
            <span className="hw-orb h-2.5 w-2.5" aria-hidden="true"><span className="hw-orb-core h-2.5 w-2.5" /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-100">Next: {nextUp.label}</p>
              <p className="text-xs text-slate-500">
                {formatTime12(nextUp.time)} ({offsetLabel(nextUp.time, nowMinutes)})
              </p>
            </div>
            <Badge tone="signal">{nextUp.kind === 'habit' ? 'Habit' : 'Block'}</Badge>
          </div>
        )}

        {items.length === 0 ? (
          <div className="py-6 text-center">
            <p className="text-sm text-slate-400">Nothing scheduled for today yet.</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
              Give a habit a time, or add a time block. The app alerts you when it is time, so the plan runs on cues instead of willpower.
            </p>
          </div>
        ) : (
          <ol className="relative space-y-2 border-l border-edge pl-4">
            {items.map((item) => {
              const habit = item.habitId ? habits.find((entry) => entry.id === item.habitId) : undefined;
              const done = habit?.completions.includes(todayKey(today)) ?? false;
              const start = hhmmToMinutes(item.time) ?? 0;
              const isNow = nowMinutes >= start && nowMinutes < start + Math.max(item.durationMin, 10);
              return (
                <li key={item.id} className="relative flex items-center gap-3 rounded-lg px-2 py-1.5">
                  <span
                    aria-hidden="true"
                    className={[
                      'absolute -left-[1.29rem] h-2 w-2 rounded-full border',
                      done
                        ? 'border-signal-400/70 bg-signal-400/80'
                        : isNow
                          ? 'border-signal-400 bg-signal-400/40 shadow-[0_0_10px_rgba(34,211,238,0.9)]'
                          : 'border-edge bg-panel',
                    ].join(' ')}
                  />
                  <span className="w-20 shrink-0 font-mono text-[11px] text-slate-500">
                    {formatTime12(item.time)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={[
                      'truncate text-sm',
                      done ? 'text-slate-500 line-through' : isNow ? 'font-medium text-signal-200' : 'text-slate-200',
                    ].join(' ')}>
                      {item.label}
                    </p>
                    {item.sub && <p className="truncate text-[11px] text-slate-600">{item.sub}</p>}
                  </div>
                  <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-slate-600">
                    {offsetLabel(item.time, nowMinutes)}
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        {unscheduled > 0 && (
          <p className="mt-4 rounded-lg border border-warmth/25 bg-warmth/5 px-3 py-2 text-xs leading-relaxed text-warmth">
            {unscheduled} habit{unscheduled === 1 ? '' : 's'} have no time yet. Set a time and alerts can nudge you at the right moment.
          </p>
        )}
        <p className="mt-3 text-[11px] leading-relaxed text-slate-600">
          Alerts fire while the app is open{permission === 'granted' ? ' and as system notifications' : ''}. Missed one? That is data, not failure - shrink the step and try again tomorrow.
        </p>
      </div>

      {blocks.length > 0 && (
        <div className="border-t border-edge px-5 py-3">
          <p className="hw-label mb-2">Saved blocks</p>
          <ul className="flex flex-wrap gap-1.5">
            {blocks.map((block) => (
              <li
                key={block.id}
                className="inline-flex items-center gap-2 rounded-lg border border-edge bg-panel/60 px-2.5 py-1.5 text-xs text-slate-300"
              >
                <span className="font-mono text-[10px] text-slate-500">{formatTime12(block.time)}</span>
                <span className="max-w-40 truncate">{block.label}</span>
                <span className="font-mono text-[10px] text-slate-600">{dayListLabel(block.days)}</span>
                <button
                  type="button"
                  onClick={() => removeBlock(block.id)}
                  aria-label={`Delete block ${block.label}`}
                  className="hw-focus text-slate-600 hover:text-alarm"
                >
                  <Icon name="trash" size={12} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {alert && (
        <div
          role="alert"
          className="fixed bottom-24 right-4 z-[60] w-[min(22rem,calc(100vw-2rem))] md:bottom-6"
        >
          <div className="hw-card rounded-2xl border border-signal-500/40 bg-ink/95 p-4 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.95)] backdrop-blur-xl">
            <div className="flex items-start gap-3">
              <span className="hw-orb mt-0.5 h-9 w-9 shrink-0" aria-hidden="true">
                <span className="hw-orb-ring h-7 w-7" />
                <span className="hw-orb-core h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="hw-label">It is time</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-100">{alert.item.label}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {formatTime12(alert.item.time)}{alert.item.sub ? ` - ${alert.item.sub}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAlert(null)}
                aria-label="Dismiss alert"
                className="hw-focus text-slate-500 hover:text-slate-200"
              >
                <Icon name="close" size={15} />
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {alert.item.habitId && (
                <Button size="sm" variant="primary" onClick={markDoneAndClose}>Mark done</Button>
              )}
              <Button size="sm" variant="secondary" onClick={snooze}>Snooze {SNOOZE_MIN}m</Button>
              <Button size="sm" variant="ghost" onClick={() => setAlert(null)}>Dismiss</Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
