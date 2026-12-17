'use client';

import { useEffect } from 'react';

import { HabitCoachChat } from '@/components/habits/HabitCoachChat';
import { HabitList } from '@/components/habits/HabitList';
import { ScheduleSection } from '@/components/habits/ScheduleSection';
import { CrisisBar } from '@/components/safety/CrisisBar';
import { Badge, Button, Card, Icon } from '@/components/ui';
import { useHabitStore, type Habit } from '@/state/useHabitStore';

function replacementPrompt(habit: Habit): string {
  const parts = [`I want to change this habit: "${habit.name}".`];
  if (habit.cue) parts.push(`It is usually set off by: ${habit.cue}.`);
  if (habit.time) parts.push(`It usually happens around ${habit.time}.`);
  if (habit.intent) parts.push(`What I would rather do instead: ${habit.intent}.`);
  parts.push('Give me a concrete plan to adjust or replace it with a healthier routine.');
  return parts.join(' ');
}

export default function HabitsPage() {
  const hydrate = useHabitStore((state) => state.hydrate);
  const isHydrated = useHabitStore((state) => state.isHydrated);
  const plan = useHabitStore((state) => state.plan);
  const dismissPlan = useHabitStore((state) => state.dismissPlan);
  const sendToCoach = useHabitStore((state) => state.sendToCoach);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const planReplacement = (habit: Habit) => {
    void sendToCoach(replacementPrompt(habit));
    document.getElementById('habit-coach')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4 px-1">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl border border-signal-400/20 bg-gradient-to-br from-signal-500/15 to-pulse-500/10 text-signal-300 shadow-[0_10px_34px_-22px_rgba(34,211,238,0.7)]">
            <Icon name="loop" size={20} />
          </span>
          <div>
            <p className="hw-label">Same cues, new routines</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-100 sm:text-3xl">Habit builder</h1>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-400">
              Name the habits you have, talk them through with the coach, and put the healthier
              versions on a schedule the app helps you keep.
            </p>
          </div>
        </div>
        <nav aria-label="Jump to a section" className="flex flex-wrap gap-2">
          <a href="#habit-list" className="hw-focus rounded-lg border border-edgesoft px-3 py-2 text-xs text-slate-400 hover:bg-panelsoft hover:text-slate-200">My habits</a>
          <a href="#habit-coach" className="hw-focus rounded-lg border border-edgesoft px-3 py-2 text-xs text-slate-400 hover:bg-panelsoft hover:text-slate-200">Coach</a>
          <a href="#schedule" className="hw-focus rounded-lg border border-edgesoft px-3 py-2 text-xs text-slate-400 hover:bg-panelsoft hover:text-slate-200">Schedule</a>
        </nav>
      </header>

      <CrisisBar />

      {!isHydrated ? (
        <div className="hw-panel h-64 animate-pulse rounded-2xl" aria-hidden="true" />
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-4">
            {plan && (
              <Card className="hw-card border-signal-500/30" aria-label="Current habit plan">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-edge px-5 py-4">
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-signal-500/10 text-signal-300">
                      <Icon name="sparkle" size={16} />
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-slate-100">{plan.title}</h2>
                      <p className="text-xs text-slate-500">
                        {plan.source === 'ai' ? 'From your coach conversation' : 'Built on this device'}
                        {plan.basedOn.length > 0 ? ` - based on ${plan.basedOn.slice(0, 3).join(', ')}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={plan.source === 'ai' ? 'signal' : 'warmth'}>
                      {plan.source === 'ai' ? 'Coach plan' : 'Offline plan'}
                    </Badge>
                    <Button size="sm" variant="ghost" onClick={dismissPlan} aria-label="Dismiss plan">Dismiss</Button>
                  </div>
                </div>
                <ol className="space-y-2.5 px-5 py-4">
                  {plan.steps.map((step, index) => (
                    <li key={`${index}-${step.slice(0, 24)}`} className="flex items-start gap-3 text-sm leading-relaxed text-slate-300">
                      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-signal-500/40 bg-signal-500/10 font-mono text-[10px] text-signal-300">
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </Card>
            )}

            <div id="habit-list" className="scroll-mt-20">
              <HabitList onPlanReplacement={planReplacement} />
            </div>

            <div id="schedule" className="scroll-mt-20">
              <ScheduleSection />
            </div>
          </div>

          <div className="min-w-0 xl:sticky xl:top-4">
            <HabitCoachChat />
          </div>
        </div>
      )}

      <aside className="rounded-xl border border-alarm/20 bg-alarm/5 p-4" aria-label="Urgent support">
        <p className="text-sm font-semibold text-slate-100">If you may be in immediate danger</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          Contact local emergency services or someone who can be with you. In the U.S., call or text 988
          for emotional crisis support. Phone service is needed; the app cannot contact anyone for you.
        </p>
        <a href="tel:988" className="hw-focus mt-3 inline-flex min-h-10 items-center rounded-lg border border-alarm/30 bg-alarm/10 px-3 py-2 text-sm font-medium text-alarm">Call 988</a>
      </aside>
      <p className="text-[11px] leading-relaxed text-slate-600">
        Habit coaching is self-guided educational support, not a diagnosis or a substitute for care.
        Conversations and schedules stay on this device.
      </p>
    </div>
  );
}
