'use client';

import { useState, type FormEvent } from 'react';

import { Button, Input } from '@/components/ui';
import { useProfileStore } from '@/state/useProfileStore';

export function PersonalMantra() {
  const isHydrated = useProfileStore((state) => state.isHydrated);
  const mantra = useProfileStore((state) => state.ui.personalMantra);
  const updateUi = useProfileStore((state) => state.updateUi);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');

  if (!isHydrated) return null;

  const edit = () => {
    setDraft(mantra);
    setIsEditing(true);
  };

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateUi({ personalMantra: draft.trim() });
    setIsEditing(false);
  };

  return (
    <section className="mt-5 max-w-xl rounded-xl border border-white/[0.08] bg-ink/35 p-3.5" aria-label="Personal mantra">
      {isEditing ? (
        <form onSubmit={save} className="space-y-2.5">
          <Input
            label="A few words for yourself"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={120}
            placeholder="One step at a time."
            autoFocus
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-600">{draft.length}/120</span>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setIsEditing(false)}>Cancel</Button>
              <Button type="submit" size="sm" variant="primary">Save mantra</Button>
            </div>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-signal-300/80">Personal mantra</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-200">
              {mantra ? `“${mantra}”` : 'Add a few words you want to carry with you today.'}
            </p>
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={edit}>
            {mantra ? 'Edit' : 'Set mantra'}
          </Button>
        </div>
      )}
    </section>
  );
}
