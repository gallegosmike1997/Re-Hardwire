'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useProfileStore } from '@/state/useProfileStore';
import {
  useStickyNotesStore,
  type StickyNote,
  type StickyNoteColor,
} from '@/state/useStickyNotesStore';

const MAX_TEXT_LENGTH = 500;

/** Sticky-paper colors. Notes use dark ink on a light paper tint. */
const NOTE_STYLES: Record<StickyNoteColor, { paper: string; dot: string; label: string }> = {
  yellow: { paper: 'border-amber-300/70 bg-amber-100/95 text-amber-950', dot: 'bg-amber-300', label: 'Yellow' },
  blue: { paper: 'border-sky-300/70 bg-sky-100/95 text-sky-950', dot: 'bg-sky-300', label: 'Blue' },
  green: { paper: 'border-emerald-300/70 bg-emerald-100/95 text-emerald-950', dot: 'bg-emerald-300', label: 'Green' },
  pink: { paper: 'border-pink-300/70 bg-pink-100/95 text-pink-950', dot: 'bg-pink-300', label: 'Pink' },
  orange: { paper: 'border-orange-300/70 bg-orange-100/95 text-orange-950', dot: 'bg-orange-300', label: 'Orange' },
};

const NOTE_COLORS = Object.keys(NOTE_STYLES) as StickyNoteColor[];

/**
 * App-wide sticky note overlay.
 *
 * A small launcher in the corner opens a panel of on-device notes. The
 * overlay renders only when the `stickyNotesEnabled` preference is on
 * (Settings → Preferences). Notes never leave the device.
 */
export function StickyNoteOverlay() {
  const enabled = useProfileStore((state) => state.ui.stickyNotesEnabled);
  const defaultColor = useProfileStore((state) => state.ui.noteColor);
  const reducedMotion = useProfileStore((state) => state.ui.reducedMotion);

  const notes = useStickyNotesStore((state) => state.notes);
  const hydrate = useStickyNotesStore((state) => state.hydrate);
  const addNote = useStickyNotesStore((state) => state.addNote);
  const updateNote = useStickyNotesStore((state) => state.updateNote);
  const removeNote = useStickyNotesStore((state) => state.removeNote);

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [editingColor, setEditingColor] = useState<StickyNoteColor>('yellow');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const startEdit = useCallback((note: Pick<StickyNote, 'id' | 'text' | 'color'>) => {
    setEditingId(note.id);
    setDraft(note.text);
    setEditingColor(note.color);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
  }, []);

  const startNewNote = useCallback(() => {
    const note = addNote('', defaultColor);
    startEdit(note);
  }, [addNote, defaultColor, startEdit]);

  const commitEdit = useCallback(() => {
    if (!editingId) return;
    if (draft.trim()) updateNote(editingId, { text: draft, color: editingColor });
    else removeNote(editingId);
    setEditingId(null);
    setDraft('');
  }, [draft, editingColor, editingId, removeNote, updateNote]);

  const closePanel = useCallback(() => {
    setOpen(false);
    setEditingId(null);
    setDraft('');
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePanel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closePanel, open]);

  if (!enabled) return null;

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Sticky notes${notes.length ? ` (${notes.length})` : ''}`}
          aria-expanded={false}
          className={[
            'hw-focus fixed right-4 z-50 flex h-12 w-12 items-center justify-center rounded-full',
            'border border-edgesoft bg-ink/90 text-signal-300 shadow-2xl backdrop-blur-xl',
            'hover:border-signal-500/40 hover:text-signal-200 print:hidden',
            'bottom-[5.75rem] md:bottom-6',
            reducedMotion ? '' : 'transition-colors duration-150',
          ].join(' ')}
        >
          <Icon name="note" size={20} />
          {notes.length > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-signal-500 px-1 font-mono text-[10px] font-semibold text-void">
              {notes.length > 9 ? '9+' : notes.length}
            </span>
          )}
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-label="Sticky notes"
          className={[
            'fixed right-4 z-50 flex max-h-[70vh] w-[min(92vw,21rem)] flex-col overflow-hidden',
            'rounded-2xl border border-edgesoft bg-ink/95 shadow-2xl backdrop-blur-xl print:hidden',
            'bottom-[6.75rem] md:bottom-[4.5rem]',
            reducedMotion ? '' : 'animate-fade-up',
          ].join(' ')}
        >
          <header className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-slate-100">Sticky notes</p>
              <p className="text-[11px] text-slate-500">Saved only on this device. {notes.length} note{notes.length === 1 ? '' : 's'}.</p>
            </div>
            <button
              type="button"
              onClick={closePanel}
              aria-label="Close sticky notes"
              className="hw-focus rounded-lg p-1.5 text-slate-500 hover:bg-panelsoft hover:text-slate-200"
            >
              <Icon name="close" size={16} />
            </button>
          </header>

          <div className="hw-scroll flex-1 space-y-2 overflow-y-auto px-3 py-3">
            {notes.length === 0 && !editingId && (
              <p className="rounded-xl border border-dashed border-edgesoft px-3 py-6 text-center text-xs leading-relaxed text-slate-500">
                A quiet place for reminders to yourself. Add a note and it stays on this device.
              </p>
            )}

            {[...notes].reverse().map((note) => {
              const style = NOTE_STYLES[note.color];
              if (editingId === note.id) {
                return (
                  <div key={note.id} className={`rounded-xl border p-2.5 ${style.paper}`}>
                    <textarea
                      ref={textareaRef}
                      value={draft}
                      maxLength={MAX_TEXT_LENGTH}
                      rows={4}
                      aria-label="Edit note"
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                          event.preventDefault();
                          commitEdit();
                        }
                      }}
                      className="hw-focus w-full resize-y rounded-lg border-0 bg-transparent text-sm leading-relaxed text-inherit placeholder:text-inherit/50 focus:outline-none"
                      placeholder="Write a reminder to yourself…"
                    />
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <div className="flex gap-1.5" role="radiogroup" aria-label="Note color">
                        {NOTE_COLORS.map((color) => (
                          <button
                            key={color}
                            type="button"
                            role="radio"
                            aria-checked={editingColor === color}
                            aria-label={NOTE_STYLES[color].label}
                            onClick={() => setEditingColor(color)}
                            className={[
                              'hw-focus h-5 w-5 rounded-full border-2',
                              NOTE_STYLES[color].dot,
                              editingColor === color ? 'border-slate-900' : 'border-transparent opacity-70',
                            ].join(' ')}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] opacity-60">{draft.length}/{MAX_TEXT_LENGTH}</span>
                        <button
                          type="button"
                          onClick={commitEdit}
                          className="hw-focus rounded-lg px-2.5 py-1.5 text-xs font-semibold underline underline-offset-2 hover:opacity-80"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            removeNote(note.id);
                            setEditingId(null);
                            setDraft('');
                          }}
                          aria-label="Delete note"
                          className="hw-focus rounded-lg px-2 py-1.5 text-xs underline underline-offset-2 hover:opacity-80"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }
              return (
                <div key={note.id} className={`group rounded-xl border p-3 ${style.paper}`}>
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{note.text}</p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[10px] opacity-70">
                    <span>{new Date(note.updatedAt).toLocaleDateString()}</span>
                    <span className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(note)}
                        className="hw-focus rounded px-1.5 py-0.5 underline underline-offset-2 hover:opacity-80"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => removeNote(note.id)}
                        className="hw-focus rounded px-1.5 py-0.5 underline underline-offset-2 hover:opacity-80"
                      >
                        Delete
                      </button>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <footer className="border-t border-white/[0.06] px-3 py-2.5">
            <button
              type="button"
              onClick={startNewNote}
              disabled={notes.length >= 20}
              className="hw-focus inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-xl border border-signal-500/30 bg-signal-500/10 px-3 py-2 text-xs font-medium text-signal-300 hover:bg-signal-500/15 disabled:opacity-50"
            >
              <Icon name="note" size={13} />
              New note
            </button>
          </footer>
        </section>
      )}
    </>
  );
}
