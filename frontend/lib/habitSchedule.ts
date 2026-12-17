/**
 * Schedule & time helpers shared by the habit builder components.
 *
 * All times are local, "HH:MM" 24h strings. A habit or block with an empty
 * time is unscheduled and never alerts. Empty `days` means every day.
 */
import type { Habit, ScheduleBlock, Weekday } from '@/state/useHabitStore';

/** Local "YYYY-MM-DD" key for a date (defaults to now). */
export function todayKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function weekdayOf(date: Date = new Date()): Weekday {
  return date.getDay() as Weekday;
}

export function hhmmToMinutes(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** "20:30" -> "8:30 PM" (falls back to the raw string when unparsable). */
export function formatTime12(hhmm: string): string {
  const total = hhmmToMinutes(hhmm);
  if (total === null) return hhmm || '—';
  const hours24 = Math.floor(total / 60);
  const minutes = `${total % 60}`.padStart(2, '0');
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${minutes} ${suffix}`;
}

export function occursOnDay(days: Weekday[], weekday: Weekday): boolean {
  return days.length === 0 || days.includes(weekday);
}

export interface ScheduleItem {
  id: string;
  kind: 'habit' | 'block';
  label: string;
  /** Extra context line (cue / intent for habits, plain for blocks). */
  sub: string;
  time: string;
  durationMin: number;
  /** Present for habit items so "done" actions can find them. */
  habitId?: string;
}

/** Everything scheduled on a given day, sorted by start time. */
export function buildDaySchedule(habits: Habit[], blocks: ScheduleBlock[], date: Date = new Date()): ScheduleItem[] {
  const weekday = weekdayOf(date);
  const items: ScheduleItem[] = [];

  for (const habit of habits) {
    if (habit.archived || !habit.time || hhmmToMinutes(habit.time) === null) continue;
    if (!occursOnDay(habit.days, weekday)) continue;
    items.push({
      id: `habit-${habit.id}`,
      kind: 'habit',
      habitId: habit.id,
      label: habit.name,
      sub: habit.intent || habit.cue,
      time: habit.time,
      durationMin: 15,
    });
  }

  for (const block of blocks) {
    if (!block.time || hhmmToMinutes(block.time) === null) continue;
    if (!occursOnDay(block.days, weekday)) continue;
    items.push({
      id: `block-${block.id}`,
      kind: 'block',
      label: block.label,
      sub: `${block.durationMin} min block`,
      time: block.time,
      durationMin: block.durationMin,
    });
  }

  return items.sort((a, b) => (hhmmToMinutes(a.time) ?? 0) - (hhmmToMinutes(b.time) ?? 0));
}

/** The next item that has not fully started yet, if any. */
export function findNextUp(items: ScheduleItem[], nowMinutes: number): ScheduleItem | null {  for (const item of items) {
    const start = hhmmToMinutes(item.time);
    if (start === null) continue;
    if (start + Math.min(item.durationMin, 15) >= nowMinutes) return item;
  }
  return null;
}

/** Human "in 25 min" / "now" / "2h ago" style offset label. */
export function offsetLabel(time: string, nowMinutes: number): string {
  const start = hhmmToMinutes(time);
  if (start === null) return '';
  const delta = start - nowMinutes;
  if (Math.abs(delta) < 5) return 'now';
  const minutes = Math.abs(delta);
  const unit = minutes >= 60
    ? `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ''}`
    : `${minutes}m`;
  return delta > 0 ? `in ${unit}` : `${unit} ago`;
}

/** Longest run of consecutive days (ending today, or yesterday when today has
 *  no completion yet) with at least one habit completed. Frozen days bridge
 *  the streak without adding to it. */
export function habitStreak(completions: string[], freezeDays: string[] = []): number {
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
