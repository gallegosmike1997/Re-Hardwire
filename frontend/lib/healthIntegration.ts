import { Capacitor } from '@capacitor/core';
import { Health, type HealthDataType, type HealthSample } from '@capgo/capacitor-health';

export interface DailyHealthValue {
  date: string;
  value: number;
}

export interface LocalHealthSummary {
  authorizedTypes: HealthDataType[];
  syncedAt: string;
  steps: DailyHealthValue[];
  sleepMinutes: DailyHealthValue[];
  hrvMilliseconds: DailyHealthValue[];
  warnings: string[];
}

const READ_TYPES: HealthDataType[] = ['steps', 'sleep', 'heartRateVariability'];
const LOOKBACK_DAYS = 7;

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function sampleDateKey(sample: HealthSample): string | null {
  const date = new Date(sample.endDate || sample.startDate);
  return Number.isNaN(date.getTime()) ? null : localDateKey(date);
}

function dailySums(samples: HealthSample[]): DailyHealthValue[] {
  const totals = new Map<string, number>();
  for (const sample of samples) {
    const date = sampleDateKey(sample);
    if (!date || !Number.isFinite(sample.value)) continue;
    totals.set(date, (totals.get(date) ?? 0) + sample.value);
  }
  return [...totals.entries()]
    .map(([date, value]) => ({ date, value: Math.round(value) }))
    .sort((left, right) => left.date.localeCompare(right.date))
    .slice(-LOOKBACK_DAYS);
}

function dailySleep(samples: HealthSample[]): DailyHealthValue[] {
  const asleepStates = new Set(['asleep', 'rem', 'deep', 'light']);
  return dailySums(samples.filter((sample) => !sample.sleepState || asleepStates.has(sample.sleepState)));
}

function dailyMedians(samples: HealthSample[]): DailyHealthValue[] {
  const values = new Map<string, number[]>();
  for (const sample of samples) {
    const date = sampleDateKey(sample);
    if (!date || !Number.isFinite(sample.value)) continue;
    values.set(date, [...(values.get(date) ?? []), sample.value]);
  }
  return [...values.entries()]
    .map(([date, dayValues]) => {
      const sorted = dayValues.sort((left, right) => left - right);
      const middle = Math.floor(sorted.length / 2);
      const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
      return { date, value: Math.round(median) };
    })
    .sort((left, right) => left.date.localeCompare(right.date))
    .slice(-LOOKBACK_DAYS);
}

async function readSummary(authorizedTypes: HealthDataType[], deniedTypes: HealthDataType[] = []): Promise<LocalHealthSummary> {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - LOOKBACK_DAYS);
  const range = { startDate: start.toISOString(), endDate: end.toISOString() };
  const allowed = new Set(authorizedTypes);
  const warnings = deniedTypes.length
    ? [`Access was not granted for: ${deniedTypes.join(', ')}.`]
    : [];

  const run = async <T,>(label: string, operation: Promise<T> | null): Promise<T | null> => {
    if (!operation) return null;
    try {
      return await operation;
    } catch (error) {
      const detail = error instanceof Error ? ` ${error.message}` : '';
      warnings.push(`Could not read ${label}.${detail}`);
      return null;
    }
  };

  const [stepsResult, sleepResult, hrvResult] = await Promise.all([
    run('steps', allowed.has('steps')
      ? Health.queryAggregated({ ...range, dataType: 'steps', bucket: 'day', aggregation: 'sum' })
      : null),
    run('sleep', allowed.has('sleep')
      ? Health.readSamples({ ...range, dataType: 'sleep', limit: 1000 })
      : null),
    run('heart-rate variability', allowed.has('heartRateVariability')
      ? Health.readSamples({ ...range, dataType: 'heartRateVariability', limit: 1000 })
      : null),
  ]);

  return {
    authorizedTypes,
    syncedAt: new Date().toISOString(),
    steps: stepsResult?.samples
      .map((sample) => {
        const date = new Date(sample.startDate);
        return { date: Number.isNaN(date.getTime()) ? '' : localDateKey(date), value: Math.round(sample.value) };
      })
      .filter((sample) => sample.date && Number.isFinite(sample.value))
      .slice(-LOOKBACK_DAYS) ?? [],
    sleepMinutes: sleepResult ? dailySleep(sleepResult.samples) : [],
    hrvMilliseconds: hrvResult ? dailyMedians(hrvResult.samples) : [],
    warnings,
  };
}

function requireNativePlatform(): void {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('Health data is available only in the iOS or Android app.');
  }
}

export async function connectHealthData(): Promise<LocalHealthSummary> {
  requireNativePlatform();
  const availability = await Health.isAvailable();
  if (!availability.available) {
    throw new Error(availability.reason || 'Apple Health or Health Connect is not available on this device.');
  }
  const authorization = await Health.requestAuthorization({ read: READ_TYPES, write: [] });
  const authorized = READ_TYPES.filter((type) => authorization.readAuthorized.includes(type));
  if (!authorized.length) {
    throw new Error('No health data access was granted. You can try again or continue without connecting.');
  }
  const denied = READ_TYPES.filter((type) => authorization.readDenied.includes(type));
  return readSummary(authorized, denied);
}

export async function refreshHealthData(): Promise<LocalHealthSummary> {
  requireNativePlatform();
  const availability = await Health.isAvailable();
  if (!availability.available) {
    throw new Error(availability.reason || 'Apple Health or Health Connect is not available on this device.');
  }
  const authorization = await Health.checkAuthorization({ read: READ_TYPES, write: [] });
  const authorized = READ_TYPES.filter((type) => authorization.readAuthorized.includes(type));
  if (!authorized.length) {
    throw new Error('No health data access is currently available. Reconnect or review access in your health settings.');
  }
  const denied = READ_TYPES.filter((type) => authorization.readDenied.includes(type));
  return readSummary(authorized, denied);
}

export function getDailyLoadContext(summary: LocalHealthSummary): string {
  const latestSleep = summary.sleepMinutes[summary.sleepMinutes.length - 1] ?? null;
  const sleepValues = summary.sleepMinutes.map((entry) => entry.value).sort((left, right) => left - right);
  const typicalSleep = sleepValues.length ? sleepValues[Math.floor(sleepValues.length / 2)] : null;
  const latestSteps = summary.steps[summary.steps.length - 1] ?? null;
  const stepValues = summary.steps.map((entry) => entry.value).sort((left, right) => left - right);
  const typicalSteps = stepValues.length ? stepValues[Math.floor(stepValues.length / 2)] : null;
  const latestHrv = summary.hrvMilliseconds[summary.hrvMilliseconds.length - 1] ?? null;
  const hrvValues = summary.hrvMilliseconds.map((entry) => entry.value).sort((left, right) => left - right);
  const typicalHrv = hrvValues.length ? hrvValues[Math.floor(hrvValues.length / 2)] : null;
  const differences: string[] = [];

  if (latestSleep && summary.sleepMinutes.length > 1 && typicalSleep !== null && latestSleep.value < typicalSleep) {
    differences.push('your latest recorded sleep is below your recent pattern');
  }
  if (latestSteps && summary.steps.length > 1 && typicalSteps !== null && latestSteps.value > typicalSteps) {
    differences.push('your latest recorded steps are above your recent pattern');
  }
  if (latestHrv && summary.hrvMilliseconds.length > 1 && typicalHrv !== null && latestHrv.value < typicalHrv) {
    differences.push('your latest HRV is below your recent readings');
  }

  return differences.length
    ? `Recent context: ${differences.join(' and ')}. If that fits how you feel, you might leave more room for rest and choose a smaller plan.`
    : 'Use these readings alongside how you feel when choosing a manageable plan for today.';
}
