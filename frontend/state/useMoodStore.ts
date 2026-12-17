import { create } from 'zustand';

import { config } from '@/lib/config';
import { getStorage, setStorage } from '@/lib/storage';

export type MoodState = 'stable' | 'activated' | 'overwhelmed' | 'depleted';

export interface MoodEntry {
  id: string;
  mood: MoodState;
  createdAt: string;
}

interface MoodStateStore {
  entries: MoodEntry[];
  isHydrated: boolean;
  hydrate: () => void;
  recordMood: (mood: MoodState) => void;
}

const MAX_MOOD_ENTRIES = 500;
const VALID_MOODS = new Set<MoodState>(['stable', 'activated', 'overwhelmed', 'depleted']);

function normaliseEntries(value: unknown): MoodEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): MoodEntry[] => {
    if (!entry || typeof entry !== 'object') return [];
    const candidate = entry as Partial<MoodEntry>;
    if (!candidate.mood || !VALID_MOODS.has(candidate.mood)
      || typeof candidate.createdAt !== 'string') return [];
    return [{
      id: typeof candidate.id === 'string' ? candidate.id : `mood_${candidate.createdAt}`,
      mood: candidate.mood,
      createdAt: candidate.createdAt,
    }];
  }).slice(-MAX_MOOD_ENTRIES);
}

function persist(entries: MoodEntry[]): void {
  setStorage(config.storage.moodHistoryKey, entries);
}

export const useMoodStore = create<MoodStateStore>((set, get) => ({
  entries: [],
  isHydrated: false,

  hydrate: () => {
    if (get().isHydrated) return;
    set({
      entries: normaliseEntries(getStorage<unknown>(config.storage.moodHistoryKey)),
      isHydrated: true,
    });
  },

  recordMood: (mood) => {
    const existing = get().isHydrated
      ? get().entries
      : normaliseEntries(getStorage<unknown>(config.storage.moodHistoryKey));
    const entry: MoodEntry = {
      id: `mood_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`,
      mood,
      createdAt: new Date().toISOString(),
    };
    const entries = [...existing, entry].slice(-MAX_MOOD_ENTRIES);
    persist(entries);
    set({ entries, isHydrated: true });
  },
}));
