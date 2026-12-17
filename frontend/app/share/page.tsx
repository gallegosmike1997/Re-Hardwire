'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { CrisisBar } from '@/components/safety/CrisisBar';
import { Card, Icon } from '@/components/ui';
import { collectEmblemStats, evaluateEmblems, TIER_COLORS } from '@/lib/emblems';
import { encode, renderSVG } from 'uqr';
import { getStorage, setStorage } from '@/lib/storage';
import { selectNonPrivateHabits, useHabitStore } from '@/state/useHabitStore';
import { useRelationshipStore } from '@/state/useRelationshipStore';
import { useSuccessStore } from '@/state/useSuccessStore';

const NAME_KEY = 're-hardwire-share-name';

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

/**
 * Share card: a generated, opt-in summary of the user's growth rendered as an
 * ID-style card with a QR code. Everything is assembled on this device — the
 * QR encodes the summary text itself, so scanning it just shows the words;
 * nothing links back to the user and no server is involved.
 */
export default function ShareCardPage() {
  const hydrateHabits = useHabitStore((state) => state.hydrate);
  const isHydrated = useHabitStore((state) => state.isHydrated);
  const habits = useHabitStore((state) => state.habits);
  const freezeDays = useHabitStore((state) => state.freezeDays);

  const hydrateWins = useSuccessStore((state) => state.hydrate);
  const wins = useSuccessStore((state) => state.wins);
  const isWinsHydrated = useSuccessStore((state) => state.isHydrated);

  const hydrateRelationships = useRelationshipStore((state) => state.hydrate);
  const contacts = useRelationshipStore((state) => state.contacts);
  const isRelationshipsHydrated = useRelationshipStore((state) => state.isHydrated);

  const [displayName, setDisplayName] = useState('');
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState<'ok' | 'unsupported' | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    hydrateHabits();
    hydrateWins();
    hydrateRelationships();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- storage is client-only; empty on the server render
    setDisplayName(getStorage<string>(NAME_KEY) ?? '');
  }, [hydrateHabits, hydrateWins, hydrateRelationships]);

  const ready = isHydrated && isWinsHydrated && isRelationshipsHydrated;

  const summary = useMemo(() => {
    if (!ready) return null;
    const completions = selectNonPrivateHabits(habits).flatMap((habit) => habit.completions);
    const stats = collectEmblemStats({
      habitCompletions: completions,
      freezeCount: freezeDays.length,
      blockCount: 0,
      winCount: wins.length,
      contactCount: contacts.length,
    });
    const emblems = evaluateEmblems(stats);
    const earned = emblems.filter((entry) => entry.earned !== null);
    return { stats, emblems, earned, completionCount: completions.length };
  }, [ready, habits, freezeDays, wins, contacts]);

  const shareName = displayName.trim() || 'A friend of Re-Hardwire';

  const shareText = useMemo(() => {
    if (!summary) return '';
    const parts = [
      `${shareName} is rebuilding, one honest day at a time.`,
      `${summary.stats.streak}-day streak · ${summary.completionCount} habits kept · ${summary.stats.distinctDays} days active · ${summary.stats.wins} micro-wins · ${summary.earned.length} emblems earned.`,
      'Self-guided support, kept local. #ReHardwire',
    ];
    return parts.join('\n');
  }, [summary, shareName]);

  const qrSvg = useMemo(() => {
    if (!summary) return '';
    const compact = `Re-Hardwire · ${shareName} · ${summary.stats.streak}-day streak · ${summary.completionCount} habits kept · ${summary.stats.wins} micro-wins · ${summary.earned.length} emblems. Self-guided, local-first support.`;
    return renderSVG(compact, {
      pixelSize: 8,
      border: 2,
      whiteColor: '#e9eff7',
      blackColor: '#0b1017',
    });
  }, [summary, shareName]);

  const saveName = (value: string) => {
    setDisplayName(value);
    if (value.trim()) setStorage(NAME_KEY, value);
    else setStorage(NAME_KEY, '');
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const nativeShare = async () => {
    if (typeof navigator === 'undefined' || 'share' in navigator === false) {
      setShared('unsupported');
      setTimeout(() => setShared(null), 2500);
      return;
    }
    try {
      await navigator.share({ title: 'Re-Hardwire growth card', text: shareText });
      setShared('ok');
      setTimeout(() => setShared(null), 2500);
    } catch {
      // User dismissed the share sheet; nothing to do.
    }
  };

  const downloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas || !summary) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1200;
    const H = 760;
    canvas.width = W;
    canvas.height = H;

    // Card background.
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0d1420');
    bg.addColorStop(1, '#101725');
    ctx.fillStyle = bg;
    roundedRect(ctx, 0, 0, W, H, 36);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34,211,238,0.35)';
    ctx.lineWidth = 3;
    roundedRect(ctx, 24, 24, W - 48, H - 48, 24);
    ctx.stroke();

    // Header.
    ctx.fillStyle = '#67e4f9';
    ctx.font = '600 30px monospace';
    ctx.fillText('RE·HARDWIRE', 70, 110);
    ctx.fillStyle = 'rgba(226,232,240,0.55)';
    ctx.font = '22px sans-serif';
    ctx.fillText('PERSONAL GROWTH CARD · SELF-GUIDED, LOCAL-FIRST', 70, 148);

    // Name.
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '700 64px sans-serif';
    ctx.fillText(shareName.slice(0, 26), 70, 260);

    // Stat rows.
    const rows: Array<[string, string]> = [
      ['Current streak', `${summary.stats.streak} days`],
      ['Habits kept', `${summary.completionCount}`],
      ['Days active', `${summary.stats.distinctDays}`],
      ['Micro-wins logged', `${summary.stats.wins}`],
      ['Emblems earned', `${summary.earned.length} of ${summary.emblems.length}`],
      ['Care circle', `${summary.stats.contacts}`],
    ];
    let y = 340;
    ctx.font = '26px sans-serif';
    for (const [label, value] of rows) {
      ctx.fillStyle = 'rgba(148,163,184,0.85)';
      ctx.fillText(label, 70, y);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 26px monospace';
      ctx.fillText(value, 430, y);
      ctx.font = '26px sans-serif';
      y += 56;
    }

    // Emblem tiers line.
    const tierLine = summary.earned
      .map((entry) => `${TIER_COLORS[entry.earned as keyof typeof TIER_COLORS].label} ${entry.def.name}`)
      .slice(0, 4)
      .join(' · ');
    ctx.fillStyle = 'rgba(103,228,249,0.85)';
    ctx.font = '20px monospace';
    ctx.fillText(tierLine || 'No emblems yet — every streak starts at zero.', 70, y + 30);

    // QR panel, drawn from the raw matrix.
    const compact = `Re-Hardwire · ${shareName} · ${summary.stats.streak}-day streak · ${summary.completionCount} habits kept · ${summary.stats.wins} micro-wins · ${summary.earned.length} emblems. Self-guided, local-first support.`;
    const qr = encode(compact) as { size: number; data: boolean[][] };
    const qrPx = 220;
    const qrX = W - qrPx - 90;
    const qrY = 120;
    ctx.fillStyle = '#e9eff7';
    roundedRect(ctx, qrX - 20, qrY - 20, qrPx + 40, qrPx + 40, 16);
    ctx.fill();
    const moduleSize = qrPx / qr.size;
    ctx.fillStyle = '#0b1017';
    for (let row = 0; row < qr.size; row += 1) {
      for (let col = 0; col < qr.size; col += 1) {
        if (qr.data[row][col]) {
          ctx.fillRect(qrX + col * moduleSize, qrY + row * moduleSize, moduleSize + 0.5, moduleSize + 0.5);
        }
      }
    }
    ctx.fillStyle = 'rgba(148,163,184,0.7)';
    ctx.font = '16px sans-serif';
    ctx.fillText('Scan to read the card', qrX - 10, qrY + qrPx + 44);

    // Footer.
    ctx.fillStyle = 'rgba(100,116,139,0.9)';
    ctx.font = '18px sans-serif';
    ctx.fillText('Not medical care. In crisis, call or text 988 (U.S.).', 70, H - 60);

    const link = document.createElement('a');
    link.download = 're-hardwire-growth-card.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4 px-1">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl border border-signal-400/20 bg-gradient-to-br from-signal-500/15 to-pulse-500/10 text-signal-300 shadow-[0_10px_34px_-22px_rgba(34,211,238,0.7)]">
            <Icon name="send" size={20} />
          </span>
          <div>
            <p className="hw-label">Your growth, shareable if you want</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-100 sm:text-3xl">Share card</h1>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-400">
              An opt-in ID-style card of your progress, generated entirely on this device. The QR
              code carries the summary text itself — scanning it just shows the words, and nothing
              links back to you.
            </p>
          </div>
        </div>
      </header>

      <CrisisBar />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="hw-panel" aria-label="Card details">
          <div className="grid gap-4">
            <label className="grid gap-1.5 text-xs text-slate-400">
              Name on the card (stays on this device)
              <input
                value={displayName}
                onChange={(event) => saveName(event.target.value)}
                placeholder="How you want to be credited"
                maxLength={26}
                className="hw-focus rounded-xl border border-edge bg-panel/60 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-600"
              />
            </label>

            {!ready || !summary ? (
              <div className="h-64 animate-pulse rounded-2xl bg-panelsoft" aria-hidden="true" />
            ) : (
              <div className="rounded-2xl border border-signal-400/25 bg-gradient-to-br from-signal-500/10 via-panel/80 to-pulse-500/10 p-5">
                <div className="flex items-center justify-between border-b border-edge pb-3">
                  <p className="font-mono text-xs tracking-[0.2em] text-signal-300">RE·HARDWIRE</p>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">Growth card</p>
                </div>
                <p className="mt-4 truncate text-2xl font-semibold tracking-tight text-slate-100">{shareName}</p>
                <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                  {[
                    ['Current streak', `${summary.stats.streak} days`],
                    ['Habits kept', `${summary.completionCount}`],
                    ['Days active', `${summary.stats.distinctDays}`],
                    ['Micro-wins', `${summary.stats.wins}`],
                    ['Emblems', `${summary.earned.length} of ${summary.emblems.length}`],
                    ['Care circle', `${summary.stats.contacts}`],
                  ].map(([label, value]) => (
                    <div key={label} className="flex items-baseline justify-between gap-3 border-b border-edge/50 pb-1.5">
                      <dt className="text-xs text-slate-500">{label}</dt>
                      <dd className="font-mono text-sm text-slate-100">{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
                  {summary.earned.length > 0
                    ? summary.earned.map((entry) => `${TIER_COLORS[entry.earned as keyof typeof TIER_COLORS].label} ${entry.def.name}`).join(' · ')
                    : 'No emblems yet — every streak starts at zero.'}
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void nativeShare()}
                disabled={!ready}
                className="hw-focus inline-flex min-h-10 items-center gap-2 rounded-xl bg-signal-500 px-4 py-2 text-sm font-semibold text-void shadow-glow transition-colors hover:bg-signal-400 disabled:opacity-50"
              >
                <Icon name="send" size={15} />
                Share…
              </button>
              <button
                type="button"
                onClick={() => void copyText()}
                disabled={!ready}
                className="hw-focus inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/[0.1] bg-ink/30 px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-white/[0.2] disabled:opacity-50"
              >
                <Icon name="note" size={15} />
                {copied ? 'Copied' : 'Copy share text'}
              </button>
              <button
                type="button"
                onClick={downloadPng}
                disabled={!ready}
                className="hw-focus inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/[0.1] bg-ink/30 px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-white/[0.2] disabled:opacity-50"
              >
                <Icon name="check" size={15} />
                Download PNG
              </button>
            </div>
            {shared === 'unsupported' && (
              <p role="status" className="text-xs text-warmth">
                This browser has no native share sheet — copy the text or download the card instead.
              </p>
            )}
          </div>
        </Card>

        <Card className="hw-panel" aria-label="Share QR code">
          <div className="flex flex-col items-center gap-3">
            <p className="text-sm font-semibold text-slate-100">Scan-to-read code</p>
            {qrSvg ? (
              <div
                className="rounded-2xl border border-edge p-3"
                aria-label="QR code containing this card's summary text"
                // uqr returns a standalone SVG string we style at generation time.
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            ) : (
              <div className="h-56 w-56 animate-pulse rounded-2xl bg-panelsoft" aria-hidden="true" />
            )}
            <p className="max-w-[16rem] text-center text-[11px] leading-relaxed text-slate-500">
              The code holds only the summary sentence. Scanning it shows the words — there is no
              link, account, or profile behind it.
            </p>
          </div>
        </Card>
      </div>

      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

      <p className="text-[11px] leading-relaxed text-slate-600">
        Sharing is always opt-in and the card only ever includes the numbers shown here — never
        chat transcripts, support plans, or crisis contacts. Re-Hardwire is self-guided support,
        not medical care.
      </p>
    </div>
  );
}
