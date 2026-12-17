'use client';

import { useState, type FormEvent } from 'react';

import { Badge, Button, Card, Icon, Input, Textarea, Toggle } from '@/components/ui';
import { dayListLabel } from '@/lib/habitCoach';
import { HABIT_PACKS, type HabitTemplate } from '@/lib/habitPacks';
import { formatTime12, todayKey } from '@/lib/habitSchedule';
import { canAnchorHabit, useHabitStore, type Habit, type Weekday } from '@/state/useHabitStore';

const WEEKDAY_CHIPS: Array<{ day: Weekday; short: string }> = [
  { day: 0, short: 'S' },
  { day: 1, short: 'M' },
  { day: 2, short: 'T' },
  { day: 3, short: 'W' },
  { day: 4, short: 'T' },
  { day: 5, short: 'F' },
  { day: 6, short: 'S' },
];

interface FormState {
  id: string | null;
  name: string;
  cue: string;
  time: string;
  days: Weekday[];
  intent: string;
  isPrivate: boolean;
  anchorHabitId: string;
}

const EMPTY_FORM: FormState = {
  id: null,
  name: '',
  cue: '',
  time: '',
  days: [],
  intent: '',
  isPrivate: false,
  anchorHabitId: '',
};

/** One starter pack row: what it is, and a one-tap import. */
function StarterPackRow({ pack, onAdd }: { pack: (typeof HABIT_PACKS)[number]; onAdd: (templates: HabitTemplate[]) => void }) {
  return (
    <div className="rounded-xl border border-edge bg-panel/50 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-200">{pack.title}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{pack.description}</p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate-600">
            {pack.habits.length} habits · edit anything after importing
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => onAdd(pack.habits)}>
          Add pack
        </Button>
      </div>
    </div>
  );
}

/** Last 7 local days as "YYYY-MM-DD", oldest first. */
function recentDays(): string[] {
  const days: string[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - offset);
    days.push(todayKey(date));
  }
  return days;
}

function StreakDots({ habit }: { habit: Habit }) {
  const days = recentDays();
  return (
    <span className="flex items-center gap-1" aria-label="Last 7 days">
      {days.map((day) => {
        const done = habit.completions.includes(day);
        return (
          <span
            key={day}
            aria-hidden="true"
            className={[
              'h-1.5 w-1.5 rounded-full',
              done ? 'bg-signal-400 shadow-[0_0_6px_rgba(34,211,238,0.8)]' : 'bg-slate-700',
            ].join(' ')}
          />
        );
      })}
      <span className="ml-1 font-mono text-[10px] text-slate-500">{habit.completions.length} total</span>
    </span>
  );
}

export function HabitList({ onPlanReplacement }: { onPlanReplacement: (habit: Habit) => void }) {
  const habits = useHabitStore((state) => state.habits.filter((habit) => !habit.archived));
  const addHabit = useHabitStore((state) => state.addHabit);
  const updateHabit = useHabitStore((state) => state.updateHabit);
  const removeHabit = useHabitStore((state) => state.removeHabit);
  const toggleCompletion = useHabitStore((state) => state.toggleCompletion);
  const freezeDays = useHabitStore((state) => state.freezeDays);
  const toggleFreeze = useHabitStore((state) => state.toggleFreeze);

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [packsOpen, setPacksOpen] = useState(false);

  const frozenToday = freezeDays.includes(todayKey());

  const addPack = (templates: HabitTemplate[]) => {
    for (const template of templates) {
      addHabit({
        name: template.name,
        cue: template.cue,
        time: template.time,
        days: [...template.days],
        intent: template.intent,
      });
    }
    setPacksOpen(false);
  };

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (habit: Habit) => {
    setForm({
      id: habit.id,
      name: habit.name,
      cue: habit.cue,
      time: habit.time,
      days: habit.days,
      intent: habit.intent,
      isPrivate: Boolean(habit.isPrivate),
      anchorHabitId: habit.anchorHabitId ?? '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const toggleDay = (day: Weekday) => {
    setForm((current) => ({
      ...current,
      days: current.days.includes(day)
        ? current.days.filter((entry) => entry !== day)
        : [...current.days, day],
    }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setFormError('Give the habit a name first.');
      return;
    }
    const payload = {
      name: form.name.trim(),
      cue: form.cue.trim(),
      time: form.time,
      days: form.days,
      intent: form.intent.trim(),
      isPrivate: form.isPrivate,
      anchorHabitId: form.anchorHabitId || undefined,
    };
    const saved = form.id ? updateHabit(form.id, payload) : addHabit(payload);
    if (!saved) {
      setFormError('Choose a different anchor so this habit chain does not loop back on itself.');
      return;
    }
    setFormOpen(false);
    setForm(EMPTY_FORM);
  };

  const today = todayKey();

  return (
    <Card className="hw-panel" aria-label="My habits">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
            <Icon name="loop" size={17} />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-100">My habits</h2>
            <p className="text-xs text-slate-500">Name the routine, its cue, and what you would rather do.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="neutral">{habits.length} active</Badge>
          <button
            type="button"
            aria-pressed={frozenToday}
            onClick={() => toggleFreeze(todayKey())}
            title="Bridge a day off without breaking your streak"
            className={[
              'hw-focus rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors',
              frozenToday
                ? 'border-signal-500/50 bg-signal-500/10 text-signal-300'
                : 'border-edge bg-panel/60 text-slate-500 hover:text-slate-200',
            ].join(' ')}
          >
            <Icon name="clock" size={12} className="mr-1 inline" />
            {frozenToday ? 'Today frozen' : 'Freeze today'}
          </button>
          {formOpen ? (
            <Button size="sm" variant="ghost" onClick={() => setFormOpen(false)}>Close</Button>
          ) : (
            <Button size="sm" variant="secondary" onClick={openAdd}>
              <Icon name="check" size={14} />
              Add habit
            </Button>
          )}
        </div>
      </div>

      {packsOpen && (
        <div className="grid gap-2 border-b border-edge px-5 py-4 sm:grid-cols-2" aria-label="Starter habit packs">
          {HABIT_PACKS.map((pack) => (
            <StarterPackRow key={pack.id} pack={pack} onAdd={addPack} />
          ))}
          <p className="text-[11px] leading-relaxed text-slate-600 sm:col-span-2">
            Packs are starting points, not assignments — delete or edit anything that does not fit your life.
          </p>
        </div>
      )}

      {formOpen && (
        <form onSubmit={submit} className="grid gap-3 border-b border-edge px-5 py-4 sm:grid-cols-2" aria-label="Habit form">
          <label className="grid gap-1.5 text-xs text-slate-400">
            Habit (what you do now)
            <Input
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Scrolling my phone after dinner"
            />
          </label>
          <label className="grid gap-1.5 text-xs text-slate-400">
            Cue (what sets it off)
            <Input
              value={form.cue}
              onChange={(event) => setForm((current) => ({ ...current, cue: event.target.value }))}
              placeholder="Finishing dinner / feeling bored"
            />
          </label>
          <label className="grid gap-1.5 text-xs text-slate-400">
            Usual time (optional)
            <Input
              type="time"
              value={form.time}
              onChange={(event) => setForm((current) => ({ ...current, time: event.target.value }))}
            />
          </label>
          <div className="grid gap-1.5 text-xs text-slate-400">
            Days (none = every day)
            <div className="flex gap-1.5" role="group" aria-label="Days of the week">
              {WEEKDAY_CHIPS.map((chip, index) => (
                <button
                  key={`${chip.day}-${index}`}
                  type="button"
                  aria-pressed={form.days.includes(chip.day)}
                  onClick={() => toggleDay(chip.day)}
                  className={[
                    'hw-focus h-9 w-9 rounded-lg border font-mono text-xs transition-colors',
                    form.days.includes(chip.day)
                      ? 'border-signal-500/60 bg-signal-500/15 text-signal-300'
                      : 'border-edge bg-panel/60 text-slate-500 hover:text-slate-200',
                  ].join(' ')}
                >
                  {chip.short}
                </button>
              ))}
            </div>
          </div>
          <label className="grid gap-1.5 text-xs text-slate-400">
            Do this after (optional)
            <select
              value={form.anchorHabitId}
              onChange={(event) => setForm((current) => ({ ...current, anchorHabitId: event.target.value }))}
              className="hw-focus min-h-10 rounded-lg border border-edge bg-panel px-3 py-2 text-sm text-slate-200"
            >
              <option value="">No anchor</option>
              {habits
                .filter((habit) => canAnchorHabit(habits, form.id, habit.id))
                .map((habit) => (
                  <option key={habit.id} value={habit.id}>{habit.name}</option>
                ))}
            </select>
            <span className="text-[11px] leading-relaxed text-slate-600">Pick a routine to do immediately before this one. Loops are blocked.</span>
          </label>
          <label className="grid gap-1.5 text-xs text-slate-400 sm:col-span-2">
            Healthier replacement (what you would rather do)
            <Textarea
              value={form.intent}
              onChange={(event) => setForm((current) => ({ ...current, intent: event.target.value }))}
              placeholder="A 10-minute walk while the sun is still up"
              rows={2}
            />
          </label>
          <div className="sm:col-span-2">
            <Toggle
              checked={form.isPrivate}
              onChange={(isPrivate) => setForm((current) => ({ ...current, isPrivate }))}
              label="Keep this habit private"
              description="Hide it from the home widget and its progress summary. It remains visible in your habit list and schedule."
            />
          </div>
          {formError && <p role="alert" className="text-xs text-alarm sm:col-span-2">{formError}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" variant="primary" size="sm">{form.id ? 'Save changes' : 'Add habit'}</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setFormOpen(false)}>Cancel</Button>
          </div>
        </form>
      )}

      {habits.length === 0 && !formOpen ? (
        <div className="px-5 py-8 text-center">
          <p className="text-sm text-slate-400">No habits yet.</p>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
            Start with the one routine that costs you the most. One habit, one cue, one small replacement - the coach can help you shape it.
          </p>
          <Button size="sm" variant="primary" className="mt-4" onClick={openAdd}>Add your first habit</Button>
          <div className="mt-2">
            <Button size="sm" variant="ghost" onClick={() => setPacksOpen(true)}>Or browse starter packs</Button>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-edge">
          {habits.map((habit) => {
            const doneToday = habit.completions.includes(today);
            const anchor = habits.find((candidate) => candidate.id === habit.anchorHabitId);
            return (
              <li key={habit.id} className="flex flex-wrap items-start gap-3 px-5 py-4">
                <button
                  type="button"
                  aria-pressed={doneToday}
                  aria-label={doneToday ? `Mark ${habit.name} as not done today` : `Mark ${habit.name} as done today`}
                  onClick={() => toggleCompletion(habit.id, today)}
                  className={[
                    'hw-focus mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border transition-colors',
                    doneToday
                      ? 'border-signal-400/70 bg-signal-500/20 text-signal-300 shadow-[0_0_14px_-4px_rgba(34,211,238,0.8)]'
                      : 'border-edge bg-panel/60 text-slate-600 hover:border-signal-500/50 hover:text-signal-300',
                  ].join(' ')}
                >
                  <Icon name="check" size={14} />
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className={['text-sm font-medium', doneToday ? 'text-slate-500 line-through' : 'text-slate-100'].join(' ')}>
                      {habit.name}
                    </p>
                    {habit.isPrivate && <Badge tone="neutral">Private</Badge>}
                    {habit.time && (
                      <Badge tone="neutral">
                        <Icon name="clock" size={11} className="mr-1 inline" />
                        {formatTime12(habit.time)}
                      </Badge>
                    )}
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-600">{dayListLabel(habit.days)}</span>
                  </div>
                  {habit.cue && <p className="mt-1 truncate text-xs text-slate-500">Cue: {habit.cue}</p>}
                  {anchor && <p className="mt-1 truncate text-xs text-pulse-300/80">After: {anchor.name}</p>}
                  {habit.intent && <p className="mt-0.5 truncate text-xs text-signal-300/80">Instead: {habit.intent}</p>}
                  <div className="mt-2"><StreakDots habit={habit} /></div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onPlanReplacement(habit)}
                    title="Ask the coach for a healthier replacement"
                  >
                    <Icon name="sparkle" size={14} />
                    <span className="hidden sm:inline">Plan replacement</span>
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => openEdit(habit)} aria-label={`Edit ${habit.name}`}>
                    <Icon name="note" size={14} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => removeHabit(habit.id)}
                    aria-label={`Delete ${habit.name}`}
                    className="hover:text-alarm"
                  >
                    <Icon name="trash" size={14} />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
