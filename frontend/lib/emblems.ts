/**
 * Tiered emblem/token definitions and evaluation.
 *
 * Emblems are digital-only rewards computed from on-device stats — nothing is
 * granted by a server, nothing can be bought, and nothing leaves the device.
 * The visuals on the dashboard are placeholder rings; real emblem artwork
 * replaces them later without changing this contract.
 */
import type { IconName } from '@/components/ui/Icon';
import { getStorage } from '@/lib/storage';
import { habitStreak } from '@/lib/habitSchedule';

export type EmblemTier = 'bronze' | 'silver' | 'gold';
export type EmblemCategory = 'progress' | 'participation' | 'community' | 'accomplishment';

export interface EmblemTierSpec {
  tier: EmblemTier;
  /** Stat value needed to earn this tier. */
  at: number;
}

export interface EmblemDef {
  id: string;
  name: string;
  /** What the emblem stands for, shown on the shelf and the share card. */
  description: string;
  category: EmblemCategory;
  icon: IconName;
  /** Stat the emblem's tiers are measured against. */
  stat:
    | 'habitCompletions'
    | 'distinctDays'
    | 'streak'
    | 'wins'
    | 'blocks'
    | 'contacts'
    | 'freezes'
    | 'sharpBest'
    | 'simonBest'
    | 'nbackBest';
  tiers: EmblemTierSpec[];
}

export interface EmblemStats {
  habitCompletions: number;
  distinctDays: number;
  streak: number;
  wins: number;
  blocks: number;
  contacts: number;
  freezes: number;
  sharpBest: number;
  simonBest: number;
  nbackBest: number;
}

export const TIER_ORDER: EmblemTier[] = ['bronze', 'silver', 'gold'];

/** Placeholder palette for the tier rings until real emblem art lands. */
export const TIER_COLORS: Record<EmblemTier, { ring: string; text: string; label: string }> = {
  bronze: { ring: 'border-[#c98a4b]/70', text: 'text-[#e0a96d]', label: 'Bronze' },
  silver: { ring: 'border-[#b8c4d0]/70', text: 'text-[#cdd8e4]', label: 'Silver' },
  gold: { ring: 'border-[#f0c84c]/80', text: 'text-[#f5d67a]', label: 'Gold' },
};

export const EMBLEMS: EmblemDef[] = [
  {
    id: 'routine-keeper',
    name: 'Routine keeper',
    description: 'Habit completions logged, one honest check at a time.',
    category: 'progress',
    icon: 'loop',
    stat: 'habitCompletions',
    tiers: [{ tier: 'bronze', at: 10 }, { tier: 'silver', at: 50 }, { tier: 'gold', at: 150 }],
  },
  {
    id: 'steady-candle',
    name: 'Steady candle',
    description: 'A streak still burning — consistency over intensity.',
    category: 'progress',
    icon: 'activity',
    stat: 'streak',
    tiers: [{ tier: 'bronze', at: 3 }, { tier: 'silver', at: 7 }, { tier: 'gold', at: 21 }],
  },
  {
    id: 'day-walker',
    name: 'Day walker',
    description: 'Distinct days with at least one habit kept.',
    category: 'participation',
    icon: 'sparkle',
    stat: 'distinctDays',
    tiers: [{ tier: 'bronze', at: 3 }, { tier: 'silver', at: 10 }, { tier: 'gold', at: 30 }],
  },
  {
    id: 'win-gardener',
    name: 'Win gardener',
    description: 'Micro-wins logged and named, however small they looked.',
    category: 'participation',
    icon: 'trophy',
    stat: 'wins',
    tiers: [{ tier: 'bronze', at: 5 }, { tier: 'silver', at: 25 }, { tier: 'gold', at: 100 }],
  },
  {
    id: 'time-architect',
    name: 'Time architect',
    description: 'Time blocks placed on the schedule by design, not by crisis.',
    category: 'participation',
    icon: 'clock',
    stat: 'blocks',
    tiers: [{ tier: 'bronze', at: 1 }, { tier: 'silver', at: 5 }, { tier: 'gold', at: 15 }],
  },
  {
    id: 'circle-tender',
    name: 'Circle tender',
    description: 'People you trusted enough to put in your care network.',
    category: 'community',
    icon: 'person',
    stat: 'contacts',
    tiers: [{ tier: 'bronze', at: 2 }, { tier: 'silver', at: 4 }, { tier: 'gold', at: 8 }],
  },
  {
    id: 'bridge-of-grace',
    name: 'Bridge of grace',
    description: 'Days you froze on purpose — proof that rest is part of the plan.',
    category: 'community',
    icon: 'moon',
    stat: 'freezes',
    tiers: [{ tier: 'bronze', at: 1 }, { tier: 'silver', at: 3 }, { tier: 'gold', at: 6 }],
  },
  {
    id: 'sharp-shooter',
    name: 'Sharp shooter',
    description: 'Best single round across the focus games.',
    category: 'accomplishment',
    icon: 'sparkle',
    stat: 'sharpBest',
    tiers: [{ tier: 'bronze', at: 15 }, { tier: 'silver', at: 30 }, { tier: 'gold', at: 50 }],
  },
  {
    id: 'pattern-mind',
    name: 'Pattern mind',
    description: 'Longest Simon sequence played back from memory.',
    category: 'accomplishment',
    icon: 'play',
    stat: 'simonBest',
    tiers: [{ tier: 'bronze', at: 5 }, { tier: 'silver', at: 10 }, { tier: 'gold', at: 15 }],
  },
  {
    id: 'deep-well',
    name: 'Deep well',
    description: 'Best N-back run held in working memory.',
    category: 'accomplishment',
    icon: 'flask',
    stat: 'nbackBest',
    tiers: [{ tier: 'bronze', at: 10 }, { tier: 'silver', at: 16 }, { tier: 'gold', at: 24 }],
  },
];

/** On-device stat values the emblem evaluation runs against. */
export function collectEmblemStats(input: {
  habitCompletions: string[];
  freezeCount: number;
  blockCount: number;
  winCount: number;
  contactCount: number;
}): EmblemStats {
  return {
    habitCompletions: input.habitCompletions.length,
    distinctDays: new Set(input.habitCompletions).size,
    streak: habitStreak(input.habitCompletions, []),
    wins: input.winCount,
    blocks: input.blockCount,
    contacts: input.contactCount,
    freezes: input.freezeCount,
    sharpBest: Math.max(
      getStorage<number>('re-hardwire-game-best-stroop') ?? 0,
      getStorage<number>('re-hardwire-game-best-math') ?? 0,
      getStorage<number>('re-hardwire-game-best-series') ?? 0,
      getStorage<number>('re-hardwire-game-best-search') ?? 0,
    ),
    simonBest: getStorage<number>('re-hardwire-game-best-simon') ?? 0,
    nbackBest: getStorage<number>('re-hardwire-game-best-nback') ?? 0,
  };
}

export interface EmblemEvaluation {
  def: EmblemDef;
  /** Highest tier reached, or null when nothing has been earned yet. */
  earned: EmblemTier | null;
  tierIndex: number;
  /** Progress toward the next unearned tier, 0..1 (1 when all tiers are held). */
  progress: number;
  nextAt: number | null;
}

export function evaluateEmblems(stats: EmblemStats): EmblemEvaluation[] {
  return EMBLEMS.map((def) => {
    const value = stats[def.stat];
    let tierIndex = -1;
    for (let i = 0; i < def.tiers.length; i += 1) {
      if (value >= def.tiers[i].at) tierIndex = i;
    }
    const earned = tierIndex >= 0 ? def.tiers[tierIndex].tier : null;
    const nextTier = def.tiers[tierIndex + 1] ?? null;
    const floorValue = tierIndex >= 0 ? def.tiers[tierIndex].at : 0;
    const progress = nextTier
      ? Math.min(1, Math.max(0, (value - floorValue) / (nextTier.at - floorValue)))
      : 1;
    return { def, earned, tierIndex, progress, nextAt: nextTier?.at ?? null };
  });
}
