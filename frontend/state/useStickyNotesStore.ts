/**
 * Sticky notes: small on-device reminders overlaid on any page.
 *
 * Notes live only in this profile's localStorage (offline-first, like every
 * other personal store). The overlay itself is rendered by
 * `components/notes/StickyNoteOverlay`, mounted app-wide in the AppShell and
 * shown when the `stickyNotesEnabled` preference is on.
 */
import { create } from 'zustand';
import { config } from '@/lib/config';
import { getStorage, removeStorage, setStorage } from '@/lib/storage';

export type StickyNoteColor = 'yellow' | 'blue' | 'green' | 'pink' | 'orange';

export interface StickyNote {
  id: string;
  text: string;
  color: StickyNoteColor;
  createdAt: string;
  updatedAt: string;
}

interface StickyNotesState {
  notes: StickyNote[];
  isHydrated: boolean;
  hydrate: () => void;
  addNote: (text: string, color?: StickyNoteColor) => StickyNote;
  updateNote: (id: string, updates: Partial<Pick<StickyNote, 'text' | 'color'>>) => void;
  removeNote: (id: string) => void;
}

const MAX_NOTES = 20;
const MAX_TEXT_LENGTH = 500;

function persist(notes: StickyNote[]) {
  if (!notes.length) removeStorage(config.storage.stickyNotesKey);
  else setStorage(config.storage.stickyNotesKey, notes);
}

function readNotes(): StickyNote[] {
  const saved = getStorage<StickyNote[]>(config.storage.stickyNotesKey);
  if (!Array.isArray(saved)) return [];
  return saved
    .filter((note) => note && typeof note.id === 'string' && typeof note.text === 'string')
    .slice(0, MAX_NOTES)
    .map((note) => ({
      id: note.id,
      text: note.text.slice(0, MAX_TEXT_LENGTH),
      color: (['yellow', 'blue', 'green', 'pink', 'orange'] as StickyNoteColor[]).includes(note.color)
        ? note.color
        : 'yellow',
      createdAt: typeof note.createdAt === 'string' ? note.createdAt : new Date().toISOString(),
      updatedAt: typeof note.updatedAt === 'string' ? note.updatedAt : new Date().toISOString(),
    }));
}

export const useStickyNotesStore = create<StickyNotesState>((set, get) => ({
  notes: [],
  isHydrated: false,
  hydrate: () => {
    if (get().isHydrated) return;
    set({ notes: readNotes(), isHydrated: true });
  },
  addNote: (text, color) => {
    const trimmed = text.trim().slice(0, MAX_TEXT_LENGTH);
    const now = new Date().toISOString();
    const note: StickyNote = {
      id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      text: trimmed,
      color: color ?? 'yellow',
      createdAt: now,
      updatedAt: now,
    };
    const notes = [...get().notes, note].slice(-MAX_NOTES);
    persist(notes);
    set({ notes });
    return note;
  },
  updateNote: (id, updates) => {
    const notes = get().notes.map((note) =>
      note.id === id
        ? {
            ...note,
            text: updates.text !== undefined ? updates.text.trim().slice(0, MAX_TEXT_LENGTH) : note.text,
            color: updates.color ?? note.color,
            updatedAt: new Date().toISOString(),
          }
        : note,
    );
    persist(notes);
    set({ notes });
  },
  removeNote: (id) => {
    const notes = get().notes.filter((note) => note.id !== id);
    persist(notes);
    set({ notes });
  },
}));
