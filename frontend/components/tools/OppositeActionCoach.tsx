'use client';

import { useState } from 'react';

const SUGGESTIONS: Record<string, string> = {
  anger: 'If it is safe, try a pause, a calmer tone, or taking space before responding.',
  fear: 'Only when there is no real danger, consider one small, safe approach step. You do not need to rush.',
  sadness: 'Try one small, low-pressure activity or reach toward someone safe; there is no need to force a mood change.',
  shame: 'Consider one self-respecting action or sharing with a person who has earned your trust.',
  guilt: 'If you caused harm, an honest repair may fit the facts. If it does not, choose a self-respecting step instead.',
  disgust: 'Keep your boundaries. If it is safe and fits your values, consider a small step rather than an automatic rejection.',
  other: 'Choose a small action that differs from the urge while protecting your safety and values.',
};

export function OppositeActionCoach() {
  const [emotion, setEmotion] = useState('');
  const [factCheck, setFactCheck] = useState('');
  const [urge, setUrge] = useState('');
  const [action, setAction] = useState('');

  return (
    <div className="mt-5 max-w-2xl space-y-3 rounded-xl border border-pulse-500/20 bg-pulse-500/[0.04] p-4">
      <div>
        <p className="text-sm font-medium text-slate-200">Opposite-action coach</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">Use this only when the emotion or urge does not fit the facts or your goals. Safety comes first.</p>
      </div>
      <label className="grid gap-1.5 text-xs text-slate-400">
        What emotion is here?
        <select
          value={emotion}
          onChange={(event) => setEmotion(event.target.value)}
          className="hw-focus min-h-10 rounded-lg border border-edge bg-panel px-3 py-2 text-sm text-slate-200"
        >
          <option value="">Choose an emotion</option>
          <option value="anger">Anger</option>
          <option value="fear">Fear</option>
          <option value="sadness">Sadness</option>
          <option value="shame">Shame</option>
          <option value="guilt">Guilt</option>
          <option value="disgust">Disgust</option>
          <option value="other">Another emotion</option>
        </select>
      </label>
      <label className="grid gap-1.5 text-xs text-slate-400">
        What is the emotion urging you to do? (Optional)
        <input
          value={urge}
          onChange={(event) => setUrge(event.target.value)}
          maxLength={240}
          className="hw-focus min-h-10 rounded-lg border border-edge bg-panel px-3 py-2 text-sm text-slate-200"
          placeholder="For example: avoid a conversation"
        />
      </label>
      <fieldset className="space-y-2">
        <legend className="text-xs text-slate-400">Does acting on that urge fit the facts and protect your safety?</legend>
        <div className="flex flex-wrap gap-2">
          {[
            ['yes', 'Yes'],
            ['no', 'No'],
            ['unsure', 'Not sure'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={factCheck === value}
              onClick={() => setFactCheck(value)}
              className={[
                'hw-focus min-h-9 rounded-lg border px-3 py-1.5 text-xs transition-colors',
                factCheck === value
                  ? 'border-signal-500/50 bg-signal-500/10 text-signal-300'
                  : 'border-edge bg-panel/60 text-slate-400 hover:text-slate-200',
              ].join(' ')}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      {factCheck === 'yes' && (
        <p className="rounded-lg border border-edge bg-panel/50 p-3 text-xs leading-relaxed text-slate-300">
          Respond to the situation as it is. Opposite action may not be a fit when the emotion is protecting you or the urge supports a needed boundary.
        </p>
      )}
      {factCheck === 'unsure' && (
        <p className="rounded-lg border border-edge bg-panel/50 p-3 text-xs leading-relaxed text-slate-300">
          You can pause rather than decide now. Check the facts with someone you trust; do not use this exercise to override a safety concern.
        </p>
      )}
      {factCheck === 'no' && emotion && (
        <div className="space-y-2 rounded-lg border border-signal-500/20 bg-panel/50 p-3">
          <p className="text-xs leading-relaxed text-slate-300">{SUGGESTIONS[emotion]}</p>
          <label className="grid gap-1.5 text-xs text-slate-400">
            What is one small, safe action you could choose?
            <input
              value={action}
              onChange={(event) => setAction(event.target.value)}
              maxLength={240}
              className="hw-focus min-h-10 rounded-lg border border-edge bg-void/60 px-3 py-2 text-sm text-slate-200"
              placeholder="You can leave this blank."
            />
          </label>
          {urge && <p className="text-[11px] text-slate-600">Your urge: {urge}</p>}
          {action && <p className="text-[11px] text-signal-300">Your idea: {action}</p>}
        </div>
      )}
    </div>
  );
}
