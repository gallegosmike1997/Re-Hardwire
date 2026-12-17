/**
 * Habit coach helpers.
 *
 * `buildCoachContext` packs the user's habits and schedule into the backend's
 * `coaching_context` channel (max 3 entries, trimmed to 240 characters by the
 * backend) so the coach persona can speak to the user's actual routines.
 *
 * `buildOfflineHabitReply` is the offline fallback: a deterministic, cue-based
 * plan builder that mirrors the coach's format so the page stays useful with
 * no network. Replies that start with `OFFLINE_PLAN_PREFIX` are saved as the
 * active plan by the store.
 */
import type { Habit, ScheduleBlock, Weekday } from '@/state/useHabitStore';

export const OFFLINE_PLAN_PREFIX = 'OFFLINE HABIT PLAN\n\n';

export const CRISIS_REPLY_SUFFIX = [
  'If you may be in immediate danger, contact local emergency services.',
  'In the U.S., call or text 988 for emotional crisis support when a phone connection is available.',
].join(' ');

const CONTEXT_ENTRY_LIMIT = 240;
const CONTEXT_ENTRY_COUNT = 3;

function clamp(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, CONTEXT_ENTRY_LIMIT);
}

/** Day names for the shared weekday encoding (0 = Sunday). */
export const DAY_LABELS: Record<Weekday, string> = {
  0: 'Sun',
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
};

/** Compact "Mon, Wed, Fri" style label; empty days means every day. */
export function dayListLabel(days: Weekday[]): string {
  if (!days.length) return 'Every day';
  return [...days].sort().map((day) => DAY_LABELS[day]).join(', ');
}

/**
 * Build the coaching_context entries for the coach service. Keeps to the
 * backend's three-entry budget and describes the habit work in the same
 * channel the chat page uses for recent wins.
 */
export function buildCoachContext(habits: Habit[], blocks: ScheduleBlock[], focusText: string): string[] {
  const active = habits.filter((habit) => !habit.archived);
  const entries: string[] = [
    clamp('Habit coaching session. Help the user adjust or replace habits with healthier routines, one small change at a time.'),
  ];

  if (active.length) {
    const described = active.slice(0, 4).map((habit) => {
      const cue = habit.cue ? `cue: ${habit.cue}` : 'cue: not set';
      const time = habit.time ? `around ${habit.time}` : 'no set time';
      const intent = habit.intent ? `, wants: ${habit.intent}` : '';
      return `${habit.name} (${cue}, ${time}${intent})`;
    }).join('; ');
    entries.push(clamp(`Their habits: ${described}`));
  } else {
    entries.push(clamp('They have not added habits yet; help them name one current routine worth changing.'));
  }

  const anchors = [
    ...active.filter((habit) => habit.time).map((habit) => `${habit.name} ${habit.time}`),
    ...blocks.map((block) => `${block.label} ${block.time}`),
  ].slice(0, 5);
  entries.push(clamp(anchors.length
    ? `Schedule anchors: ${anchors.join(', ')}`
    : `No schedule anchors yet. Question focus: ${focusText}`));

  return entries.slice(0, CONTEXT_ENTRY_COUNT);
}

/** Small cue-keyword driven environment suggestions. */
const CUE_SWAPS: Array<{ match: RegExp; swap: string }> = [
  { match: /phone|scroll|social|tiktok|instagram|twitter|reddit/i, swap: 'Charge the phone in another room tonight so the cue is physically out of reach.' },
  { match: /tv|netflix|video game|gaming|youtube/i, swap: 'Put the remote or controller in a drawer after the planned session ends.' },
  { match: /snack|sugar|soda|energy drink|smoke|vape|drink|beer|wine/i, swap: 'Keep the replacement (water, tea, gum) where the old habit usually starts.' },
  { match: /snooze|late|morning|bed/i, swap: 'Move the alarm across the room so getting up is already the first rep.' },
  { match: /procrastinat|putting off|avoid|distract/i, swap: 'Open only the one file or tab the task needs; close the rest before starting.' },
];

function environmentSwap(cue: string, name: string): string {
  const found = CUE_SWAPS.find((entry) => entry.match.test(cue) || entry.match.test(name));
  return found ? found.swap : 'Make the healthier choice the visible, easy one and put one small obstacle between you and the old routine.';
}

function shrinkFirstStep(intent: string, name: string): string {
  if (intent.trim()) return `First week, shrink "${intent}" to a two-minute version - just enough to keep the streak alive.`;
  return `First week, shrink "${name}" to a two-minute version - just enough to keep the streak alive.`;
}

/**
 * Deterministic offline plan. Mirrors the coach's output shape (title line,
 * then short lines) so `savePlanFromReply` can parse either.
 */
export function buildOfflineHabitPlan(habits: Habit[]): { title: string; steps: string[] } {
  const active = habits.filter((habit) => !habit.archived);
  const steps: string[] = [];

  if (!active.length) {
    return {
      title: 'Start with one routine',
      steps: [
        'Add the one habit that costs you the most - just one, not a list.',
        'Write down its cue: the time, place or feeling that sets it off.',
        'Name what you would rather do in that exact moment, even a smaller version of it.',
        'Come back and tap "Plan a replacement" and this builder will turn it into steps.',
      ],
    };
  }

  const keystone = active[0];
  steps.push(`Work on ONE habit first: "${keystone.name}". Stack nothing new until it holds for a week.`);

  for (const habit of active.slice(0, 3)) {
    const when = habit.cue.trim() || (habit.time ? `at ${habit.time}` : 'the moment it usually starts');
    const instead = habit.intent.trim() || 'do the smallest healthier version of it';
    steps.push(`When ${when}, I will ${instead} - same cue, different routine.`);
  }

  const anchor = [...active].find((habit) => habit.time) ?? null;
  if (anchor) {
    steps.push(`Stack onto your anchor: right after "${anchor.name}" at ${anchor.time}, start the replacement while the cue is fresh.`);
  } else {
    steps.push('Pick a fixed time in the Schedule tab - habits stick to clocks and places, not to motivation.');
  }

  steps.push(shrinkFirstStep(keystone.intent, keystone.name));
  steps.push(environmentSwap(keystone.cue, keystone.name));

  if (active.some((habit) => habit.time)) {
    steps.push('Your schedule already carries the reminder - keep alerts on and let the app nudge you at the set times.');
  } else {
    steps.push('Set a time on each habit in the Schedule tab so alerts can nudge you at the right moment.');
  }

  steps.push('Mark each day you win. After 7 days, keep anything above 50% and shrink the rest further - smaller beats stalled.');

  return { title: 'Habit reset plan', steps };
}

/** Full offline reply body: plan text the store can save as a plan. */
export function buildOfflineHabitReply(habits: Habit[], userText: string): string {
  const plan = buildOfflineHabitPlan(habits);
  const lines = [
    OFFLINE_PLAN_PREFIX + plan.title,
    '',
    ...plan.steps.map((step) => `- ${step}`),
    '',
    `On your message: "${userText.replace(/\s+/g, ' ').slice(0, 140)}" - this plan came from the on-device builder because the coach service is not reachable right now. Reconnect and ask again for a more personal plan.`,
  ];
  return lines.join('\n');
}
