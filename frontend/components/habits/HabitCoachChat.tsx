'use client';

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';

import { ChatMessage } from '@/components/chat/ChatMessage';
import { Badge, Button, Icon, Notice } from '@/components/ui';
import { OFFLINE_PLAN_PREFIX } from '@/lib/habitCoach';
import { useHabitStore } from '@/state/useHabitStore';

const STARTERS = [
  'I scroll my phone for about two hours every night and I want that time back.',
  'I snack late every evening. Help me replace it with something healthier.',
  'My mornings are chaos. Build me a routine I can actually keep.',
  'I keep skipping my walk after work. What should replace the slump?',
];

/**
 * Habit-focused coach conversation. Same streaming coach service as /chat,
 * but the request carries the user's habits and schedule as coaching context
 * and replies can be saved as the active habit plan.
 */
export function HabitCoachChat() {
  const messages = useHabitStore((state) => state.chat.messages);
  const isSending = useHabitStore((state) => state.chat.isSending);
  const error = useHabitStore((state) => state.chat.error);
  const input = useHabitStore((state) => state.input);
  const setInput = useHabitStore((state) => state.setInput);
  const sendToCoach = useHabitStore((state) => state.sendToCoach);
  const clearChat = useHabitStore((state) => state.clearChat);
  const hasPlan = useHabitStore((state) => state.plan !== null);

  const areaRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);
  const [draftError, setDraftError] = useState('');

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const onScroll = () => {
      const distance = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      pinnedRef.current = distance < 120;
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (pinnedRef.current) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isSending]);

  const submit = async () => {
    if (!input.trim() || isSending) return;
    setDraftError('');
    try {
      await sendToCoach();
    } catch {
      setDraftError('Could not send that message. Try again.');
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submit();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submit();
    }
  };

  const lastAssistant = [...messages].reverse().find((message) => message.role === 'assistant');
  const isOfflineReply = Boolean(lastAssistant?.content.startsWith(OFFLINE_PLAN_PREFIX));

  return (
    <section
      id="habit-coach"
      aria-label="Habit coach"
      className="hw-panel flex h-[min(76vh,820px)] min-h-[480px] min-w-0 flex-col overflow-hidden shadow-[0_24px_70px_-44px_rgba(0,0,0,0.9)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-signal-400/20 bg-gradient-to-br from-signal-500/15 to-pulse-500/10 text-signal-300">
            <Icon name="sparkle" size={16} />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Coach: habits &amp; routines</h2>
            <p className="text-[11px] leading-snug text-slate-500">Talk it through - get an adjustment or replacement plan.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={isOfflineReply ? 'warmth' : 'signal'}>
            {isOfflineReply ? 'On-device builder' : 'Coach service'}
          </Badge>
          {messages.length > 0 && (
            <Button size="sm" variant="ghost" onClick={clearChat}>New</Button>
          )}
        </div>
      </div>

      <div ref={scrollerRef} className="hw-scroll flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="px-4 py-6">
            <div className="mx-auto max-w-md text-center">
              <span className="hw-orb mx-auto h-24 w-24" aria-hidden="true">
                <span className="hw-orb-ring h-20 w-20" />
                <span className="hw-orb-ring h-24 w-24" style={{ animationDelay: '1.2s' }} />
                <span className="hw-orb-core h-11 w-11" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-slate-100">Talk through a habit you want to change</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                Describe the routine, when it happens and what makes it hard. The coach replies with a
                concrete plan to adjust or replace it - and you can save that plan to this page.
              </p>
            </div>
            <div className="mx-auto mt-5 grid max-w-md gap-2 pb-4">
              {STARTERS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => void sendToCoach(starter)}
                  className="hw-focus rounded-lg border border-edge bg-panel/70 px-3 py-2.5 text-left text-xs leading-relaxed text-slate-400 transition-colors hover:border-signal-500/50 hover:text-slate-200"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-2xl flex-col gap-4 px-3 py-5">
            {messages.map((message, index) => (
              <ChatMessage
                key={`${message.created_at ?? 'msg'}-${index}`}
                message={message}
                isStreaming={isSending && index === messages.length - 1 && message.role === 'assistant'}
              />
            ))}
            {isSending && (
              <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">
                <span className="animate-blink">▍</span>
                Coach is composing
              </p>
            )}
            {hasPlan && (
              <p className="text-center text-[11px] text-slate-500">
                Latest plan saved below the habit list.
              </p>
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {error && (
        <div className="px-4 pb-2">
          <Notice tone="error" onDismiss={() => useHabitStore.setState((state) => ({ chat: { ...state.chat, error: null } }))}>
            <div className="flex flex-wrap items-center gap-3">
              <span>{error}</span>
              <Button size="sm" variant="ghost" onClick={() => void sendToCoach()}>Retry</Button>
            </div>
          </Notice>
        </div>
      )}

      <form onSubmit={onSubmit} className="border-t border-edge px-3 py-3">
        <div className="flex items-end gap-2">
          <label htmlFor="habit-coach-input" className="sr-only">Message the habit coach</label>
          <textarea
            id="habit-coach-input"
            ref={areaRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Describe a habit or routine to work on…"
            rows={2}
            disabled={isSending}
            className="hw-focus hw-scroll max-h-32 min-h-[46px] w-full resize-none rounded-lg border border-edgesoft bg-ink/80 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 disabled:opacity-50"
          />
          <Button type="submit" disabled={!input.trim() || isSending} aria-label="Send to habit coach">
            <Icon name="send" size={16} />
            <span className="hidden sm:inline">{isSending ? 'Sending…' : 'Send'}</span>
          </Button>
        </div>
        {draftError && <p role="alert" className="mt-1.5 text-xs text-alarm">{draftError}</p>}
        <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
          Coaching guidance, not a diagnosis. Your conversation stays on this device.
        </p>
      </form>
    </section>
  );
}
