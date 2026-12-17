'use client';

import { useEffect, useMemo, useState } from 'react';

import { Badge, Button, Card } from '@/components/ui';
import { selectNonPrivateHabits, useHabitStore } from '@/state/useHabitStore';
import { useMoodStore, type MoodState } from '@/state/useMoodStore';
import { useReflectionStore } from '@/state/useReflectionStore';
import { useSuccessStore } from '@/state/useSuccessStore';

const MOOD_LABELS: Record<MoodState, string> = {
  stable: 'Calm & steady',
  activated: 'Activated / tense',
  overwhelmed: 'Overwhelmed',
  depleted: 'Depleted / flat',
};

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getRecentDays(): string[] {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    return localDateKey(date);
  });
}

function getWeekStart(): string {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return localDateKey(date);
}

export function WeeklyReflectionCard() {
  const habits = useHabitStore((state) => state.habits);
  const hydrateHabits = useHabitStore((state) => state.hydrate);
  const moodEntries = useMoodStore((state) => state.entries);
  const hydrateMoods = useMoodStore((state) => state.hydrate);
  const wins = useSuccessStore((state) => state.wins);
  const hydrateWins = useSuccessStore((state) => state.hydrate);
  const reflections = useReflectionStore((state) => state.entries);
  const draft = useReflectionStore((state) => state.draft);
  const setDraft = useReflectionStore((state) => state.setDraft);
  const hydrateReflection = useReflectionStore((state) => state.hydrate);
  const saveReflection = useReflectionStore((state) => state.saveReflection);
  const isReflectionHydrated = useReflectionStore((state) => state.isHydrated);
  const [status, setStatus] = useState('');

  const weekStart = useMemo(() => getWeekStart(), []);
  const days = useMemo(() => getRecentDays(), []);
  const daySet = useMemo(() => new Set(days), [days]);
  const savedReflection = reflections.find((entry) => entry.weekStart === weekStart);

  useEffect(() => {
    hydrateHabits();
    hydrateMoods();
    hydrateWins();
    hydrateReflection(weekStart);
  }, [hydrateHabits, hydrateMoods, hydrateWins, hydrateReflection, weekStart]);

  const visibleHabits = selectNonPrivateHabits(habits).filter((habit) => !habit.archived);
  const completionCount = visibleHabits.reduce(
    (total, habit) => total + habit.completions.filter((day) => daySet.has(day)).length,
    0,
  );
  const recentMoods = moodEntries.filter((entry) => daySet.has(localDateKey(new Date(entry.createdAt))));
  const latestMood = recentMoods.reduce<typeof recentMoods[number] | null>(
    (latest, entry) => !latest || entry.createdAt > latest.createdAt ? entry : latest,
    null,
  );
  const recentWins = wins.filter((win) => daySet.has(localDateKey(new Date(win.createdAt))));

  const save = () => {
    if (!saveReflection()) {
      setStatus('Keep the note to 2,000 characters or fewer.');
      return;
    }
    setStatus('Saved on this device.');
  };

  return (
    <Card title="Weekly reflection" subtitle="A local recap of your last 7 days—not a score or diagnosis. Private habits are left out.">
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-xl border border-edge bg-panel/50 p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">Mood check-ins</p>
          <p className="mt-1 text-lg font-semibold text-slate-100">{recentMoods.length}</p>
          <p className="mt-1 text-xs text-slate-500">{latestMood ? `Latest: ${MOOD_LABELS[latestMood.mood]}` : 'No check-ins yet'}</p>
        </div>
        <div className="rounded-xl border border-edge bg-panel/50 p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">Visible habit completions</p>
          <p className="mt-1 text-lg font-semibold text-slate-100">{completionCount}</p>
          <p className="mt-1 text-xs text-slate-500">Private habits are not counted.</p>
        </div>
        <div className="rounded-xl border border-edge bg-panel/50 p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">Wins logged</p>
          <p className="mt-1 text-lg font-semibold text-slate-100">{recentWins.length}</p>
          <p className="mt-1 text-xs text-slate-500">Small steps count too.</p>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-edge bg-panel/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-slate-200">What, if anything, made this week a little more manageable?</p>
          {savedReflection && <Badge tone="neutral">Note saved</Badge>}
        </div>
        <label className="sr-only" htmlFor="weekly-reflection-note">Optional weekly reflection note</label>
        <textarea
          id="weekly-reflection-note"
          value={draft}
          maxLength={2000}
          onChange={(event) => {
            setDraft(event.target.value);
            setStatus('');
          }}
          rows={3}
          placeholder="Write a few words, or leave this blank."
          className="hw-focus mt-3 w-full resize-y rounded-lg border border-edge bg-void/60 px-3 py-2.5 text-sm text-slate-200 placeholder:text-slate-600"
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-xs text-slate-500">{status || `${draft.length}/2,000 characters · saved only on this device`}</p>
          <Button size="sm" variant="secondary" onClick={save} disabled={!isReflectionHydrated}>Save reflection</Button>
        </div>
      </div>
    </Card>
  );
}
