/**
 * Habit & routine builder state.
 *
 * Everything lives on this device via `lib/storage` (profile-scoped), same as
 * the other local-first stores. The habit coach chat reuses the streaming
 * coach service (`lib/stream`) and falls back to the local plan builder in
 * `lib/habitCoach` whenever the backend is unreachable.
 */
import { create } from 'zustand';

import type { LLMMessage } from '@/lib/api';
import { config } from '@/lib/config';
import { buildCoachContext, buildOfflineHabitReply, CRISIS_REPLY_SUFFIX, OFFLINE_PLAN_PREFIX } from '@/lib/habitCoach';
import { containsCrisisLanguage } from '@/lib/safety';
import { streamConversation } from '@/lib/stream';
import { getStorage, removeStorage, setStorage } from '@/lib/storage';

const CHAT_KEY = `${config.storage.habitKey}-chat`;
const DRAFT_KEY = `${config.storage.habitKey}-draft`;
const MAX_CONTEXT_MESSAGES = 30;

/** 0 = Sunday … 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface Habit {
  id: string;
  name: string;
  /** What sets the habit off: a time, place, feeling or preceding event. */
  cue: string;
  /** 24h "HH:MM" when it usually happens; '' when unscheduled. */
  time: string;
  /** Weekdays it applies to; empty array means every day. */
  days: Weekday[];
  /** What the user would rather be doing instead. */
  intent: string;
  /** Excludes this habit from home dashboard summaries. */
  isPrivate?: boolean;
  /** Habit that should happen immediately before this one. */
  anchorHabitId?: string;
  createdAt: string;
  archived: boolean;
  /** Completed "YYYY-MM-DD" local dates, newest last. */
  completions: string[];
}

export interface ScheduleBlock {
  id: string;
  label: string;
  /** 24h "HH:MM" start. */
  time: string;
  durationMin: number;
  days: Weekday[];
  createdAt: string;
}

export interface HabitPlan {
  id: string;
  createdAt: string;
  /** 'ai' when the coach service produced it, 'offline' for the local builder. */
  source: 'ai' | 'offline';
  title: string;
  steps: string[];
  /** Names of the habits the plan was built from. */
  basedOn: string[];
}

interface HabitChatState {
  messages: LLMMessage[];
  isSending: boolean;
  error: string | null;
}

interface HabitState {
  habits: Habit[];
  blocks: ScheduleBlock[];
  plan: HabitPlan | null;
  chat: HabitChatState;
  input: string;
  /** In-app + browser alerts switch. */
  alertsEnabled: boolean;
  /** Fired alert keys "itemId:YYYY-MM-DD:HH:MM" so each fires once a day. */
  notifiedKeys: string[];
  /** Local "YYYY-MM-DD" days the user deliberately froze: streaks bridge them. */
  freezeDays: string[];
  isHydrated: boolean;

  hydrate: () => void;
  addHabit: (habit: Omit<Habit, 'id' | 'createdAt' | 'archived' | 'completions'>) => boolean;
  updateHabit: (id: string, updates: Partial<Omit<Habit, 'id' | 'createdAt'>>) => boolean;
  removeHabit: (id: string) => void;
  toggleCompletion: (id: string, date: string) => void;
  toggleFreeze: (date: string) => void;
  addBlock: (block: Omit<ScheduleBlock, 'id' | 'createdAt'>) => void;
  removeBlock: (id: string) => void;
  setInput: (value: string) => void;
  sendToCoach: (text?: string) => Promise<void>;
  clearChat: () => void;
  savePlanFromReply: (reply: string) => void;
  dismissPlan: () => void;
  setAlertsEnabled: (enabled: boolean) => void;
  markNotified: (key: string) => void;
  clearNotified: (key: string) => void;
}

function makeId(): string {
  return `hb_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function canAnchorHabit(habits: Habit[], habitId: string | null, anchorHabitId: string): boolean {
  const byId = new Map(habits.map((habit) => [habit.id, habit]));
  let current = byId.get(anchorHabitId);
  if (!current) return false;

  const visited = new Set<string>();
  while (current) {
    if (current.id === habitId || visited.has(current.id)) return false;
    visited.add(current.id);
    current = current.anchorHabitId ? byId.get(current.anchorHabitId) : undefined;
  }
  return true;
}

function normaliseMessages(messages: unknown): LLMMessage[] {
  if (!Array.isArray(messages)) return [];
  return messages.flatMap((message): LLMMessage[] => {
    if (!message || typeof message !== 'object') return [];
    const candidate = message as Partial<LLMMessage>;
    if ((candidate.role !== 'user' && candidate.role !== 'assistant')
      || typeof candidate.content !== 'string') return [];
    return [{ role: candidate.role, content: candidate.content }];
  });
}

interface PersistedShape {
  habits?: Habit[];
  blocks?: ScheduleBlock[];
  plan?: HabitPlan | null;
  chatMessages?: LLMMessage[];
  alertsEnabled?: boolean;
  notifiedKeys?: string[];
  freezeDays?: string[];
}

function persist(state: HabitState) {
  const payload: PersistedShape = {
    habits: state.habits,
    blocks: state.blocks,
    plan: state.plan,
    chatMessages: state.chat.messages,
    alertsEnabled: state.alertsEnabled,
    notifiedKeys: state.notifiedKeys,
    freezeDays: state.freezeDays,
  };
  setStorage(config.storage.habitKey, payload);
}

export const useHabitStore = create<HabitState>((set, get) => ({
  habits: [],
  blocks: [],
  plan: null,
  chat: { messages: [], isSending: false, error: null } as HabitChatState,
  input: '',
  alertsEnabled: true,
  notifiedKeys: [],
  freezeDays: [],
  isHydrated: false,

  hydrate: () => {
    if (get().isHydrated) return;
    const saved = getStorage<PersistedShape>(config.storage.habitKey);
    const habits = Array.isArray(saved?.habits)
      ? saved.habits.filter((habit) => habit && typeof habit.id === 'string')
      : [];
    const blocks = Array.isArray(saved?.blocks)
      ? saved.blocks.filter((block) => block && typeof block.id === 'string')
      : [];
    const plan = saved?.plan && typeof saved.plan === 'object' && Array.isArray((saved.plan as HabitPlan).steps)
      ? saved.plan
      : null;
    set({
      habits,
      blocks,
      plan,
      chat: {
        messages: normaliseMessages(saved?.chatMessages),
        isSending: false,
        error: null,
      },
      input: getStorage<string>(DRAFT_KEY) ?? '',
      alertsEnabled: saved?.alertsEnabled !== false,
      notifiedKeys: Array.isArray(saved?.notifiedKeys) ? saved.notifiedKeys : [],
      freezeDays: Array.isArray(saved?.freezeDays)
        ? saved.freezeDays.filter((day) => typeof day === 'string')
        : [],
      isHydrated: true,
    });
  },

  addHabit: (habit) => {
    if (habit.anchorHabitId && !canAnchorHabit(get().habits, null, habit.anchorHabitId)) return false;
    const next: Habit = {
      ...habit,
      id: makeId(),
      createdAt: new Date().toISOString(),
      archived: false,
      completions: [],
    };
    set({ habits: [...get().habits, next] });
    persist(get());
    return true;
  },

  updateHabit: (id, updates) => {
    const habits = get().habits;
    const current = habits.find((habit) => habit.id === id);
    if (!current) return false;
    const anchorHabitId = Object.prototype.hasOwnProperty.call(updates, 'anchorHabitId')
      ? updates.anchorHabitId
      : current.anchorHabitId;
    if (anchorHabitId && !canAnchorHabit(habits, id, anchorHabitId)) return false;
    set({
      habits: habits.map((habit) => (habit.id === id ? { ...habit, ...updates } : habit)),
    });
    persist(get());
    return true;
  },

  removeHabit: (id) => {
    set({
      habits: get().habits
        .filter((habit) => habit.id !== id)
        .map((habit) => (habit.anchorHabitId === id ? { ...habit, anchorHabitId: undefined } : habit)),
    });
    persist(get());
  },

  toggleCompletion: (id, date) => {
    set({
      habits: get().habits.map((habit) => {
        if (habit.id !== id) return habit;
        const done = habit.completions.includes(date);
        return {
          ...habit,
          completions: done
            ? habit.completions.filter((entry) => entry !== date)
            : [...habit.completions, date],
        };
      }),
    });
    persist(get());
  },

  toggleFreeze: (date) => {
    const frozen = get().freezeDays.includes(date);
    set({
      freezeDays: frozen
        ? get().freezeDays.filter((day) => day !== date)
        : [...get().freezeDays, date].slice(-90),
    });
    persist(get());
  },

  addBlock: (block) => {
    const next: ScheduleBlock = { ...block, id: makeId(), createdAt: new Date().toISOString() };
    set({ blocks: [...get().blocks, next] });
    persist(get());
  },

  removeBlock: (id) => {
    set({ blocks: get().blocks.filter((block) => block.id !== id) });
    persist(get());
  },

  setInput: (value) => {
    set({ input: value });
    if (value) setStorage(DRAFT_KEY, value);
    else removeStorage(DRAFT_KEY);
  },

  clearChat: () => {
    if (get().chat.isSending) return;
    set({ chat: { messages: [], isSending: false, error: null }, plan: null });
    removeStorage(DRAFT_KEY);
    persist(get());
  },

  sendToCoach: async (text) => {
    const body = (text ?? get().input).trim();
    if (!body || get().chat.isSending) return;

    const userMessage: LLMMessage = {
      role: 'user',
      content: body,
      created_at: new Date().toISOString(),
    };
    const transcript = [...get().chat.messages, userMessage];
    set({ chat: { ...get().chat, messages: transcript, isSending: true, error: null }, input: '' });
    removeStorage(DRAFT_KEY);
    persist(get());

    // Crisis language never reaches the coach; answer with support first.
    if (containsCrisisLanguage(body)) {
      set({
        chat: {
          ...get().chat,
          isSending: false,
          messages: [...transcript, {
            role: 'assistant',
            content: `Let's pause the habit work for a moment.\n\n${CRISIS_REPLY_SUFFIX}`,
            created_at: new Date().toISOString(),
          }],
        },
      });
      persist(get());
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 180000);
    let content = '';
    const created_at = new Date().toISOString();
    try {
      await streamConversation(
        {
          messages: transcript.slice(-MAX_CONTEXT_MESSAGES).map((message) => ({
            ...message,
            content: message.content.slice(-4000),
          })),
          coaching_context: buildCoachContext(get().habits, get().blocks, body),
        },
        controller.signal,
        (delta) => {
          content += delta;
          set({
            chat: {
              ...get().chat,
              messages: [...transcript, { role: 'assistant', content, created_at }],
            },
          });
        },
        () => undefined,
      );
      set({ chat: { ...get().chat, isSending: false } });
    } catch {
      const offline = buildOfflineHabitReply(get().habits, body);
      set({
        chat: {
          ...get().chat,
          isSending: false,
          messages: [...transcript, {
            role: 'assistant',
            content: offline,
            created_at: new Date().toISOString(),
          }],
        },
      });
      if (offline.startsWith(OFFLINE_PLAN_PREFIX)) {
        get().savePlanFromReply(offline);
      }
    } finally {
      clearTimeout(timeout);
      persist(get());
    }
  },

  savePlanFromReply: (reply) => {
    const body = reply.startsWith(OFFLINE_PLAN_PREFIX)
      ? reply.slice(OFFLINE_PLAN_PREFIX.length).trim()
      : reply;
    const lines = body.split('\n').map((line) => line.trim()).filter(Boolean);
    if (lines.length < 2) return;
    const title = lines[0].replace(/^#+\s*/, '');
    const steps = lines.slice(1)
      .map((line) => line.replace(/^[-*\u2022\d.)\s]+/, '').trim())
      .filter((line) => line.length > 3)
      .slice(0, 8);
    if (!title || steps.length === 0) return;
    set({
      plan: {
        id: makeId(),
        createdAt: new Date().toISOString(),
        source: reply.startsWith(OFFLINE_PLAN_PREFIX) ? 'offline' : 'ai',
        title,
        steps,
        basedOn: get().habits.map((habit) => habit.name).slice(0, 6),
      },
    });
    persist(get());
  },

  dismissPlan: () => {
    set({ plan: null });
    persist(get());
  },

  setAlertsEnabled: (enabled) => {
    set({ alertsEnabled: enabled });
    persist(get());
  },

  markNotified: (key) => {
    const next = [...get().notifiedKeys.filter((entry) => entry !== key), key].slice(-200);
    set({ notifiedKeys: next });
    persist(get());
  },

  clearNotified: (key) => {
    set({ notifiedKeys: get().notifiedKeys.filter((entry) => entry !== key) });
    persist(get());
  },
}));

/** Convenience selector: active (non-archived) habits. */
export function selectActiveHabits(state: HabitState): Habit[] {
  return state.habits.filter((habit) => !habit.archived);
}

export function selectNonPrivateHabits(habits: Habit[]): Habit[] {
  return habits.filter((habit) => !habit.isPrivate);
}
