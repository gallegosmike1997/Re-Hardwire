'use client';

import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Health } from '@capgo/capacitor-health';

import { Badge, Button, Card } from '@/components/ui';
import { getDailyLoadContext, type DailyHealthValue, type LocalHealthSummary, connectHealthData, refreshHealthData } from '@/lib/healthIntegration';
import { config } from '@/lib/config';
import { getStorage, removeStorage, setStorage } from '@/lib/storage';

function latest(values: DailyHealthValue[]): DailyHealthValue | null {
  return values[values.length - 1] ?? null;
}

function formatDay(value: DailyHealthValue | null): string {
  if (!value) return 'No recent reading';
  return new Date(`${value.date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function WearableHealthCard() {
  const [summary, setSummary] = useState<LocalHealthSummary | null>(null);
  const [status, setStatus] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const isNative = Capacitor.isNativePlatform();
  const platform = Capacitor.getPlatform();

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setSummary(getStorage<LocalHealthSummary>(config.storage.healthDataKey));
    });
    return () => {
      active = false;
    };
  }, []);

  const saveSummary = (next: LocalHealthSummary) => {
    setStorage(config.storage.healthDataKey, next);
    setSummary(next);
    setStatus(next.warnings.length ? next.warnings.join(' ') : 'Updated on this device.');
  };

  const connect = async () => {
    setIsBusy(true);
    setStatus('');
    try {
      saveSummary(await connectHealthData());
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not connect to health data.');
    } finally {
      setIsBusy(false);
    }
  };

  const refresh = async () => {
    setIsBusy(true);
    setStatus('');
    try {
      saveSummary(await refreshHealthData());
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not refresh health data.');
    } finally {
      setIsBusy(false);
    }
  };

  const openHealthSettings = async () => {
    try {
      await Health.openHealthConnectSettings();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not open Health Connect settings.');
    }
  };

  const clearSummary = () => {
    removeStorage(config.storage.healthDataKey);
    setSummary(null);
    setStatus('Saved readings cleared. This does not revoke access in Apple Health or Health Connect.');
  };

  const steps = latest(summary?.steps ?? []);
  const sleep = latest(summary?.sleepMinutes ?? []);
  const hrv = latest(summary?.hrvMilliseconds ?? []);

  return (
    <Card title="Health & wearable context" subtitle="Optional, read-only summaries from Apple Health or Android Health Connect.">
      <p className="text-xs leading-relaxed text-slate-400">
        Connect your wearable to Apple Health or Health Connect first. Re-Hardwire reads steps, sleep, and heart-rate variability only after you choose to connect or refresh. Summaries stay on this device and are never sent to Re-Hardwire servers.
      </p>
      {!isNative ? (
        <p className="mt-3 rounded-lg border border-edge bg-panel/40 p-3 text-xs text-slate-500">
          Health data integration is available in the iOS and Android apps, not in the web version.
        </p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="primary" onClick={() => void connect()} disabled={isBusy}>
              {isBusy ? 'Connecting…' : summary ? 'Connect / request access' : 'Connect health data'}
            </Button>
            {summary && (
              <>
                <Button size="sm" variant="secondary" onClick={() => void refresh()} disabled={isBusy}>
                  Refresh readings
                </Button>
                {platform === 'android' && (
                  <Button size="sm" variant="ghost" onClick={() => void openHealthSettings()}>
                    Health Connect settings
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={clearSummary}>
                  Clear saved readings
                </Button>
              </>
            )}
          </div>
          {summary && (
            <div className="mt-4 space-y-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <Metric label="Steps" reading={steps} format={(value) => Math.round(value).toLocaleString()} />
                <Metric label="Sleep" reading={sleep} format={(value) => `${Math.round(value)} min`} />
                <Metric label="HRV" reading={hrv} format={(value) => `${Math.round(value)} ms`} />
              </div>
              <div className="rounded-xl border border-signal-500/20 bg-signal-500/5 p-3">
                <p className="text-xs leading-relaxed text-slate-300">{getDailyLoadContext(summary)}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Personal context only—not a medical assessment. Readings vary by device and may be incomplete.
                </p>
              </div>
              <p className="text-[11px] text-slate-600">Last refreshed {new Date(summary.syncedAt).toLocaleString()}.</p>
              {summary.warnings.map((warning) => (
                <p key={warning} className="text-xs text-amber-300">{warning}</p>
              ))}
            </div>
          )}
          {platform === 'ios' && summary && (
            <p className="mt-3 text-xs text-slate-500">To revoke access, use iOS Settings → Health → Data Access &amp; Devices.</p>
          )}
        </>
      )}
      {status && <p role="status" className="mt-3 text-xs text-slate-400">{status}</p>}
      <p className="mt-3 text-[11px] leading-relaxed text-slate-600">
        Health readings may be included in a readable JSON export or encrypted backup. Clearing saved readings here does not revoke operating-system permissions.
      </p>
    </Card>
  );
}

function Metric({
  label,
  reading,
  format,
}: {
  label: string;
  reading: DailyHealthValue | null;
  format: (value: number) => string;
}) {
  return (
    <div className="rounded-xl border border-edge bg-panel/50 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">{label}</p>
        {reading && <Badge tone="neutral">{formatDay(reading)}</Badge>}
      </div>
      <p className="mt-2 text-lg font-semibold text-slate-100">{reading ? format(reading.value) : '—'}</p>
    </div>
  );
}
