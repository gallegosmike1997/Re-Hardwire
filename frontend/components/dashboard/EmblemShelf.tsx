'use client';

import { useEffect, useMemo } from 'react';

import { Card, Icon } from '@/components/ui';
import { collectEmblemStats, evaluateEmblems, TIER_COLORS, type EmblemEvaluation } from '@/lib/emblems';
import { selectNonPrivateHabits, useHabitStore } from '@/state/useHabitStore';
import { useRelationshipStore } from '@/state/useRelationshipStore';
import { useSuccessStore } from '@/state/useSuccessStore';

const CATEGORY_LABELS: Record<EmblemEvaluation['def']['category'], string> = {
  progress: 'Progress',
  participation: 'Participation',
  community: 'Community',
  accomplishment: 'Accomplishment',
};

function EmblemChip({ entry }: { entry: EmblemEvaluation }) {
  const { def, earned, tierIndex, progress, nextAt } = entry;
  const tier = earned ? TIER_COLORS[earned] : null;
  return (
    <li
      className={[
        'flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center',
        earned ? 'border-edge bg-panel/60' : 'border-edge/50 bg-panel/30 opacity-70',
      ].join(' ')}
      title={earned ? `${def.name} — ${tier?.label}` : `${def.description} Next tier at ${nextAt}.`}
    >
      <span
        aria-hidden="true"
        className={[
          'grid h-11 w-11 place-items-center rounded-full border-2',
          tier ? tier.ring : 'border-dashed border-edge',
          earned ? '' : 'text-slate-600',
        ].join(' ')}
        style={earned && def.tiers[tierIndex]?.tier === 'gold' ? { boxShadow: '0 0 16px -4px rgba(240,200,76,0.55)' } : undefined}
      >
        <Icon name={def.icon} size={18} className={tier ? tier.text : ''} />
      </span>
      <span className={['text-[11px] font-medium leading-tight', earned ? 'text-slate-200' : 'text-slate-500'].join(' ')}>
        {def.name}
      </span>
      {earned ? (
        <span className={['font-mono text-[9px] uppercase tracking-[0.14em]', tier?.text].join(' ')}>
          {tier?.label}
        </span>
      ) : (
        <span className="font-mono text-[9px] text-slate-600">
          {def.tiers[0].at}+ {CATEGORY_LABELS[def.category].toLowerCase()}
        </span>
      )}
      {!earned && nextAt !== null && (
        <span className="h-0.5 w-full overflow-hidden rounded-full bg-panelsoft" aria-hidden="true">
          <span
            className="block h-full rounded-full bg-signal-500/60"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </span>
      )}
    </li>
  );
}

/**
 * Dashboard shelf for the tiered emblem system. Everything is computed from
 * on-device stats each render: nothing is granted remotely, nothing can be
 * bought, and the placeholder ring art is replaced by real emblem artwork
 * later without touching this contract.
 */
export function EmblemShelf() {
  const hydrateHabits = useHabitStore((state) => state.hydrate);
  const isHydrated = useHabitStore((state) => state.isHydrated);
  const habits = useHabitStore((state) => state.habits);
  const blocks = useHabitStore((state) => state.blocks);
  const freezeDays = useHabitStore((state) => state.freezeDays);

  const hydrateWins = useSuccessStore((state) => state.hydrate);
  const wins = useSuccessStore((state) => state.wins);
  const isWinsHydrated = useSuccessStore((state) => state.isHydrated);

  const hydrateRelationships = useRelationshipStore((state) => state.hydrate);
  const contacts = useRelationshipStore((state) => state.contacts);
  const isRelationshipsHydrated = useRelationshipStore((state) => state.isHydrated);

  useEffect(() => {
    hydrateHabits();
    hydrateWins();
    hydrateRelationships();
  }, [hydrateHabits, hydrateWins, hydrateRelationships]);

  const evaluations = useMemo(() => {
    if (!isHydrated || !isWinsHydrated || !isRelationshipsHydrated) return null;
    const stats = collectEmblemStats({
      habitCompletions: selectNonPrivateHabits(habits).flatMap((habit) => habit.completions),
      freezeCount: freezeDays.length,
      blockCount: blocks.length,
      winCount: wins.length,
      contactCount: contacts.length,
    });
    return evaluateEmblems(stats);
  }, [isHydrated, isWinsHydrated, isRelationshipsHydrated, habits, blocks, freezeDays, wins, contacts]);

  const earnedCount = evaluations?.filter((entry) => entry.earned !== null).length ?? 0;

  return (
    <Card
      title="Emblems"
      subtitle={
        evaluations
          ? earnedCount > 0
            ? `${earnedCount} of ${evaluations.length} earned — digital-only, earned on this device.`
            : 'Earned on this device as you build. Digital-only; nothing to buy.'
          : 'Earned on this device as you build.'
      }
    >
      {!evaluations ? (
        <div className="h-24 animate-pulse rounded-xl bg-panelsoft" aria-hidden="true" />
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {evaluations.map((entry) => (
            <EmblemChip key={entry.def.id} entry={entry} />
          ))}
        </ul>
      )}
    </Card>
  );
}
