import { create } from 'zustand';

import { config } from '@/lib/config';
import { getStorage, setStorage } from '@/lib/storage';

export interface WeeklyReflection {
  weekStart: string;
  note: string;
  updatedAt: string;
}

interface ReflectionState {
  entries: WeeklyReflection[];
  draft: string;
  activeWeekStart: string | null;
  isHydrated: boolean;
  hydrate: (weekStart: string) => void;
  setDraft: (value: string) => void;
  saveReflection: () => boolean;
}

const MAX_REFLECTION_LENGTH = 2000;
const MAX_REFLECTIONS = 104;

function normaliseEntries(value: unknown): WeeklyReflection[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): WeeklyReflection[] => {
    if (!entry || typeof entry !== 'object') return [];
    const candidate = entry as Partial<WeeklyReflection>;
    if (typeof candidate.weekStart !== 'string' || typeof candidate.note !== 'string') return [];
    return [{
      weekStart: candidate.weekStart,
      note: candidate.note.slice(0, MAX_REFLECTION_LENGTH),
      updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : '',
    }];
  }).slice(-MAX_REFLECTIONS);
}

export const useReflectionStore = create<ReflectionState>((set, get) => ({
  entries: [],
  draft: '',
  activeWeekStart: null,
  isHydrated: false,

  hydrate: (weekStart) => {
    if (get().isHydrated && get().activeWeekStart === weekStart) return;
    const entries = normaliseEntries(getStorage<unknown>(config.storage.reflectionKey));
    set({
      entries,
      draft: entries.find((entry) => entry.weekStart === weekStart)?.note ?? '',
      activeWeekStart: weekStart,
      isHydrated: true,
    });
  },

  setDraft: (draft) => set({ draft }),

  saveReflection: () => {
    const { activeWeekStart, draft } = get();
    if (!activeWeekStart || draft.length > MAX_REFLECTION_LENGTH) return false;
    const entries = get().entries.filter((entry) => entry.weekStart !== activeWeekStart);
    const note = draft.trim();
    if (note) {
      entries.push({ weekStart: activeWeekStart, note, updatedAt: new Date().toISOString() });
    }
    const next = entries.sort((left, right) => left.weekStart.localeCompare(right.weekStart)).slice(-MAX_REFLECTIONS);
    setStorage(config.storage.reflectionKey, next);
    set({ entries: next, draft: note });
    return true;
  },
}));
