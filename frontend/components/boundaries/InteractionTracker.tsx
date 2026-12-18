'use client';

import { useState } from 'react';
import {
  useRelationshipStore,
  type NetworkContact,
  EMOTION_OPTIONS,
  DURATION_PRESETS,
  contactFullName,
} from '@/state/useRelationshipStore';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/StatTile';

const EMOTION_TONE: Record<string, 'signal' | 'pulse' | 'win' | 'warmth' | 'alarm' | 'neutral'> = {
  Calm: 'win', Hopeful: 'win', Neutral: 'neutral', Anxious: 'alarm', Overwhelmed: 'alarm',
  Drained: 'pulse', Angry: 'alarm', Sad: 'warmth', Grateful: 'win', Numb: 'pulse', Energized: 'signal', Other: 'neutral',
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function SegmentedBar({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div role="radiogroup" className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const active = value === opt;
        return (
          <button
            key={opt}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt)}
            className={[
              'text-xs font-medium rounded-lg border px-3 py-2 transition-colors duration-150',
              active
                ? 'bg-signal-500 text-void border-signal-500 shadow-glow'
                : 'bg-panelsoft border-edgesoft text-slate-300 hover:bg-panelsoft/60 hover:text-slate-200',
            ].join(' ')}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

export function InteractionTracker() {
  const { contacts, boundaries, interactions, addInteraction, deleteInteraction } = useRelationshipStore();
  const [isAdding, setIsAdding] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [contactId, setContactId] = useState<string | 'general'>('general');
  const [occurredAt, setOccurredAt] = useState(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  });
  const [emotionBefore, setEmotionBefore] = useState('');
  const [emotionAfter, setEmotionAfter] = useState('');
  const [durationMode, setDurationMode] = useState<'preset' | 'custom'>('preset');
  const [durationPreset, setDurationPreset] = useState<string>('');
  const [durationCustomMinutes, setDurationCustomMinutes] = useState('');
  const [incidentDescription, setIncidentDescription] = useState('');


  const selectedContact = contactId === 'general' ? undefined : contacts.find((c) => c.id === contactId);
  const durationMinutes =
    durationMode === 'preset'
      ? Number(DURATION_PRESETS.find((p) => p.label === durationPreset)?.minutes ?? 0)
      : Number(durationCustomMinutes) || 0;
  const canSave = Boolean(occurredAt && emotionBefore && emotionAfter && durationMinutes > 0);

  const appliedBoundaries = selectedContact
    ? boundaries.filter((b) => selectedContact.appliedBoundaryIds.includes(b.id))
    : [];
  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    addInteraction({
      contactId: selectedContact?.id,
      occurredAt,
      emotionBefore,
      emotionAfter,
      durationMinutes,
      incidentDescription: incidentDescription.trim(),
    });
    setContactId('general');
    setEmotionBefore('');
    setEmotionAfter('');
    setDurationMode('preset');
    setDurationPreset('');
    setDurationCustomMinutes('');
    setIncidentDescription('');
    setIsAdding(false);
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    setOccurredAt(now.toISOString().slice(0, 16));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Interaction & Connection Log</h2>
          <p className="text-xs text-slate-400">
            Record when you connect with someone, how you felt before and after, and what happened. Nothing is sent anywhere.
          </p>
        </div>
        <Button size="sm" onClick={() => setIsAdding(!isAdding)}>
          {isAdding ? 'Cancel' : '+ Log Interaction'}
        </Button>
      </div>

      {isAdding && (
        <Card title="Log a New Interaction" padded glow>
          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Related person</label>
              <select
                value={contactId}
                onChange={(e) => setContactId(e.target.value as string | 'general')}
                className="w-full rounded-lg border border-edge bg-panel px-2.5 py-2 text-xs text-slate-200 hw-focus"
              >
                <option value="general">General / no specific person</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>{`${c.firstName} ${c.lastName}`}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Date & time of meeting</label>
              <input
                type="datetime-local"
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
                required
                className="w-full rounded-lg border border-edgesoft bg-ink/80 px-3 py-2 text-sm text-slate-100 hw-focus"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Emotion upon arrival (before)</label>
              <SegmentedBar options={EMOTION_OPTIONS} value={emotionBefore} onChange={setEmotionBefore} />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Emotion after the meeting</label>
              <SegmentedBar options={EMOTION_OPTIONS} value={emotionAfter} onChange={setEmotionAfter} />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Duration of the interaction</label>
              <SegmentedBar
                options={[...DURATION_PRESETS.map((p) => p.label), 'Custom']}
                value={durationMode === 'preset' ? durationPreset : 'Custom'}
                onChange={(value) => {
                  if (value === 'Custom') {
                    setDurationMode('custom');
                  } else {
                    setDurationMode('preset');
                    setDurationPreset(value);
                  }
                }}
              />
              {durationMode === 'custom' && (
                <div className="mt-2">
                  <label className="block text-xs font-medium text-slate-300 mb-1">Custom minutes</label>
                  <input
                    type="number"
                    min="0"
                    value={durationCustomMinutes}
                    onChange={(e) => setDurationCustomMinutes(e.target.value)}
                    className="w-full rounded-lg border border-edgesoft bg-ink/80 px-3 py-2 text-sm text-slate-100 hw-focus"
                  />
                </div>
              )}
            </div>

            {selectedContact && appliedBoundaries.length > 0 && (
              <div className="rounded-lg border border-edge/60 bg-panelsoft/40 px-3 py-2.5">
                <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">
                  Boundaries to keep in mind with {selectedContact.firstName}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {appliedBoundaries.map((b) => (
                    <span key={b.id} className="rounded-md border border-edge/60 bg-panelsoft/50 px-2 py-1 text-[10px] text-slate-300">
                      {b.title}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Describe the incident</label>
              <textarea
                value={incidentDescription}
                onChange={(e) => setIncidentDescription(e.target.value)}
                rows={6}
                className="w-full rounded-lg border border-edgesoft bg-ink/80 px-3 py-2.5 text-sm leading-relaxed text-slate-100 hw-focus resize-y"
                placeholder="There's no limit to how much you can share here. Write down what happened, what was said, and anything you want to remember."
              />
              <p className="mt-1 text-xs text-slate-500">
                This field has no length limit — share as much or as little as you need.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setIsAdding(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={!canSave}>
                Save Interaction
              </Button>
            </div>
          </form>
        </Card>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">Interaction log</h3>
          <span className="text-xs text-slate-500">{interactions.length} logged</span>
        </div>

        {interactions.length === 0 ? (
          <EmptyState
            icon="activity"
            title="No interactions logged yet"
            description="Log your first interaction above to start seeing patterns in how different people and situations affect you."
          />
        ) : (
          <div className="space-y-3">
            {[...interactions]
              .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
              .map((i) => {
                const contact = i.contactId ? contacts.find((c) => c.id === i.contactId) : undefined;
                const expanded = expandedIds.has(i.id);
                return (
                  <Card key={i.id} padded className="flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <p className="text-xs font-semibold text-slate-100 truncate">
                          {contact ? contactFullName(contact) : 'General check-in'}
                        </p>
                        <span className="text-[10px] text-slate-500">{formatDateTime(i.occurredAt)}</span>
                      </div>
                      <div className="flex flex-wrap gap-2 mb-3">
                        <Badge tone={EMOTION_TONE[i.emotionBefore] ?? 'neutral'} className="text-[10px]">
                          Before: {i.emotionBefore}
                        </Badge>
                        <Badge tone={EMOTION_TONE[i.emotionAfter] ?? 'neutral'} className="text-[10px]">
                          After: {i.emotionAfter}
                        </Badge>
                        <Badge tone="signal" className="text-[10px]">
                          {i.durationMinutes} min
                        </Badge>
                      </div>
                      <div className="relative mb-3">
                        <p
                          className={[
                            'text-xs leading-relaxed text-slate-300',
                            expanded ? '' : 'line-clamp-3',
                          ].join(' ')}
                        >
                          {i.incidentDescription || '(no description)'}
                        </p>
                        {i.incidentDescription && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(i.id)) next.delete(i.id);
                                else next.add(i.id);
                                return next;
                              })
                            }
                            className="text-[10px] font-medium text-signal-400 hover:text-signal-300 mt-1"
                          >
                            {expanded ? 'Show less' : 'Show more'}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-edge/50 pt-3">
                      <button
                        type="button"
                        onClick={() => deleteInteraction(i.id)}
                        className="text-xs font-medium text-alarm hover:text-alarm/80"
                      >
                        Remove
                      </button>
                    </div>
                  </Card>
                );
              })}
          </div>
        )}
      </section>
    </div>
  );
}