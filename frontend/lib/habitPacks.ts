/**
 * Starter habit packs: small, sensible habit sets a user can import in one
 * tap instead of facing a blank form. Purely local data — nothing leaves the
 * device. Templates are intentionally tiny; the coach can reshape them later.
 */
import type { Weekday } from '@/state/useHabitStore';

export interface HabitTemplate {
  name: string;
  cue: string;
  /** 24h "HH:MM" or '' when unscheduled. */
  time: string;
  /** Empty array = every day. */
  days: Weekday[];
  intent: string;
}

export interface HabitPack {
  id: string;
  title: string;
  description: string;
  habits: HabitTemplate[];
}

export const HABIT_PACKS: HabitPack[] = [
  {
    id: 'sleep-reset',
    title: 'Sleep reset',
    description: 'Wind the evening down so mornings stop costing so much.',
    habits: [
      { name: 'Phone on the charger across the room', cue: 'Getting into bed', time: '22:30', days: [], intent: 'Phone stays out of arm\'s reach; the alarm still works.' },
      { name: 'Lights dim and screens off', cue: 'Kitchen is clean after dinner', time: '21:30', days: [], intent: 'Lamp and a paper book or podcast instead.' },
      { name: 'Same wake-up time, even weekends', cue: 'Alarm', time: '07:00', days: [1, 2, 3, 4, 5, 6, 0], intent: 'Get up on the first alarm, feet on the floor.' },
    ],
  },
  {
    id: 'morning-launch',
    title: 'Morning launch',
    description: 'A short, repeatable start before the day takes over.',
    habits: [
      { name: 'Water before coffee', cue: 'Walking into the kitchen', time: '07:15', days: [], intent: 'One full glass while the coffee brews.' },
      { name: 'Two minutes of stretching', cue: 'After the water', time: '07:20', days: [], intent: 'Neck, shoulders, back — nothing fancy.' },
      { name: 'Write today\'s one thing', cue: 'Sitting down at the desk', time: '08:30', days: [1, 2, 3, 4, 5], intent: 'One line: what would make today count?' },
    ],
  },
  {
    id: 'screen-down',
    title: 'Screen-time down',
    description: 'Replace the scroll with something that actually restores.',
    habits: [
      { name: 'Scrolling my phone after dinner', cue: 'Finishing dinner', time: '19:30', days: [], intent: 'A 10-minute walk while the sun is still up, or music instead.' },
      { name: 'No phone for the first hour awake', cue: 'Waking up', time: '', days: [], intent: 'Coffee and breakfast first; the feed can wait.' },
      { name: 'Grayscale evenings', cue: 'Sunset', time: '20:00', days: [], intent: 'Switch the phone to grayscale until tomorrow.' },
    ],
  },
  {
    id: 'focus-start',
    title: 'Focus starters',
    description: 'Small anchors that make starting work less expensive.',
    habits: [
      { name: 'Open the document before checking messages', cue: 'Sitting down to work', time: '09:00', days: [1, 2, 3, 4, 5], intent: 'One sentence written before any inbox.' },
      { name: 'Two-minute timer on the dreaded task', cue: 'Noticing I am avoiding something', time: '', days: [1, 2, 3, 4, 5], intent: 'Two minutes counts as a win; stopping after is allowed.' },
      { name: 'Stand and look out the window each hour', cue: 'Hour chime or timer', time: '', days: [1, 2, 3, 4, 5], intent: 'One minute of distance from the screen.' },
    ],
  },
];
