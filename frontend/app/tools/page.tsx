'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { usePracticeStore } from '@/state/usePracticeStore';
import { useProfileStore } from '@/state/useProfileStore';
import { useStickyNotesStore } from '@/state/useStickyNotesStore';

type Skill = {
  id: string;
  title: string;
  group: 'Settle' | 'Think' | 'Act' | 'Connect' | 'Sensory' | 'Cognitive';
  time: string;
  description: string;
  source: string;
  sourceUrl: string;
  steps: string[];
  careNote?: string;
};

const SKILLS: Skill[] = [
  {
    id: 'grounding',
    title: 'Come back to right now',
    group: 'Settle',
    time: '2 minutes',
    description: 'Use the room around you to reconnect with the present moment.',
    source: 'VA National Center for PTSD · grounding',
    sourceUrl: 'https://www.ptsd.va.gov/disaster_events/for_everyone/selfcare_after_disaster.asp',
    steps: [
      'Keep your eyes open if that feels okay. Say your name, where you are, and today’s date.',
      'Slowly look around. Name three things you can see, noticing their color, shape, or texture.',
      'Notice two sounds. Then notice one point where your body is supported by a chair, floor, or other surface.',
      'Choose one neutral detail in the room and let your attention rest there for a few breaths.',
    ],
    careNote: 'If focusing on your senses makes things feel harder, stop and choose another kind of support.',
  },
  {
    id: 'breathing',
    title: 'Ease the pace of your breathing',
    group: 'Settle',
    time: '1 minute',
    description: 'Try a gentle, unforced breath with a comfortable, easy exhale.',
    source: 'VA National Center for PTSD · physical strategies',
    sourceUrl: 'https://www.ptsd.va.gov/professional/treat/care/toolkits/provider/selfHelpPhysical.asp',
    steps: [
      'Let your shoulders drop if that is comfortable. Keep your eyes open or closed, whichever feels better.',
      'Breathe in gently through your nose, without taking a bigger breath than usual.',
      'Let the air out slowly and easily. There is no need to hold your breath or count.',
      'Repeat for a few comfortable breaths, then let your breathing return to its own rhythm.',
    ],
    careNote: 'Stop and breathe normally if you feel dizzy, uncomfortable, or more distressed. You can skip this tool.',
  },
  {
    id: 'helpful-thinking',
    title: 'Make room for a helpful thought',
    group: 'Think',
    time: '3 minutes',
    description: 'Notice a stressful thought and look for a kinder, useful way to hold it.',
    source: 'VA Skills for Psychological Recovery · helpful thinking',
    sourceUrl: 'https://www.ptsd.va.gov/disaster_events/for_everyone/helpful_thinking.asp',
    steps: [
      'Name the situation in one plain sentence. You do not need to describe every detail.',
      'Notice what your mind is saying about it. A thought is something you are having; it does not have to be a complete picture.',
      'Ask: what would I say to someone I care about who was facing this? Keep the real difficulty in view.',
      'Choose one thought that feels both honest and a little more helpful. It does not need to sound positive.',
    ],
  },
  {
    id: 'next-step',
    title: 'Untangle one problem',
    group: 'Act',
    time: '4 minutes',
    description: 'Break one concern into options and a small first move.',
    source: 'VA Skills for Psychological Recovery · problem-solving',
    sourceUrl: 'https://www.ptsd.va.gov/disaster_events/for_providers/skills_psych_recovery.asp',
    steps: [
      'Pick one problem that is weighing on you. Set aside the parts you cannot influence right now.',
      'What would “a little better” look like? Make the goal small and specific.',
      'Think of two possible first moves. Asking someone for help or taking a short break can count.',
      'Choose one move you can try. Decide when you will do it, or what might get in the way.',
    ],
  },
  {
    id: 'small-activity',
    title: 'Choose a small restoring activity',
    group: 'Act',
    time: '2 minutes',
    description: 'Make space for one manageable activity that has mattered to you before.',
    source: 'VA Skills for Psychological Recovery · positive activities',
    sourceUrl: 'https://www.ptsd.va.gov/disaster_events/for_providers/skills_psych_recovery.asp',
    steps: [
      'Think of one small activity that has felt comforting, interesting, or meaningful before.',
      'Shrink it until it feels doable today: a few minutes of music, fresh air, a stretch, or a message to someone.',
      'Pick a time and place. You do not have to wait until you feel motivated.',
      'Afterward, notice what the experience was like. It is okay if your mood did not change.',
    ],
  },
  {
    id: 'connection',
    title: 'Reach toward support',
    group: 'Connect',
    time: '2 minutes',
    description: 'Decide whether there is a safe person who could make this moment less lonely.',
    source: 'VA Skills for Psychological Recovery · social connections',
    sourceUrl: 'https://www.ptsd.va.gov/disaster_events/for_providers/skills_psych_recovery.asp',
    steps: [
      'Think of someone who has been safe or supportive for you. You do not have to contact anyone who does not feel safe.',
      'Choose the easiest way to reach them: a call, text, or being in the same room.',
      'If words are hard, you could say: “I’m having a rough moment. Could you check in with me? You don’t have to fix it.”',
      'If no one comes to mind, consider a local support service or a mental health professional when you can access one.',
    ],
  },
  {
    id: 'mindful-noting',
    title: 'Mindful noting',
    group: 'Settle',
    time: '3 minutes',
    description: 'Observe thoughts without judgment, letting them pass like clouds.',
    source: 'VA Mobile App · Mindfulness Coach',
    sourceUrl: 'https://www.ptsd.va.gov/appvid/mobile/mindfulcoach_app.asp',
    steps: [
      'Sit comfortably and close your eyes if that feels okay.',
      'Notice thoughts as they arise, naming them silently (e.g., "planning", "worrying").',
      'Label each thought and let it pass without engaging or judging.',
      'Return attention to the breath or body whenever you get caught up.',
    ],
    careNote: 'If noticing thoughts increases anxiety, stop and choose a grounding practice instead.',
  },
  {
    id: 'fidget-grounding',
    title: 'Sensory grounding',
    group: 'Sensory',
    time: '3 minutes',
    description: 'Use touch and texture to anchor attention to the present moment.',
    source: 'VA PTSD Coach Online · be in the moment',
    sourceUrl: 'https://www.ptsd.va.gov/apps/ptsdcoachonline/tools/be-in-the-moment/pages/page-1.html',
    steps: [
      'Place your hand on a textured surface (table, fabric, stone).',
      'Notice the temperature, pressure, and pattern beneath your palm.',
      'Shift focus to the sensations in your fingers and palm.',
      'Take three slow breaths while maintaining contact with the surface.',
    ],
    careNote: 'If tactile sensations become overwhelming, discontinue and choose another practice.',
  },
  {
    id: 'fidget-focus',
    title: 'Focus fidget',
    group: 'Sensory',
    time: '2 minutes',
    description: 'Channel restless energy into a simple, repeatable hand movement.',
    source: 'VA PTSD Coach Online · be in the moment',
    sourceUrl: 'https://www.ptsd.va.gov/apps/ptsdcoachonline/tools/be-in-the-moment/pages/page-1.html',
    steps: [
      'Choose a small object (worry stone, pen, fabric edge).',
      'Run your thumb back and forth along one edge.',
      'Count each pass or notice the rhythm of the motion.',
      'When attention wanders, gently return focus to the movement.',
    ],
    careNote: 'Stop if the fidget movement increases agitation rather than reducing it.',
  },
  {
    id: 'cognitive-challenge',
    title: 'Cognitive challenge',
    group: 'Cognitive',
    time: '5 minutes',
    description: 'Identify and question a thought distortion using structured steps.',
    source: 'VA Skills for Psychological Recovery · helpful thinking worksheet',
    sourceUrl: 'https://www.ptsd.va.gov/professional/treat/type/spr/docs/SPR20_HelpfulThink_Worksheet.pdf',
    steps: [
      'Name the troubling thought in one sentence.',
      'Identify the cognitive distortion (e.g., "all-or-nothing", "catastrophizing").',
      'Ask: "Is there evidence for and against this thought?"',
      'Generate a balanced alternative thought.',
    ],
    careNote: 'If distress increases, stop and return later or choose a grounding practice.',
  },
  {
    id: 'thought-record',
    title: 'Thought record',
    group: 'Cognitive',
    time: '7 minutes',
    description: 'Write down a stressful thought and examine it with balanced questions.',
    source: 'VA MIRECC · cognitive behavioral therapy strategies',
    sourceUrl: 'https://www.mirecc.va.gov/visn5/EBT/CBT-D/Cognitive_Behavioral_Therapy_Strategies.pdf',
    steps: [
      'Describe the situation that triggered the thought.',
      'Record the automatic thought and rate your belief in it (0-100%).',
      'Identify the emotion and its intensity.',
      'Answer: "What evidence supports this thought?" and "What evidence contradicts it?"',
      'Write a balanced alternative thought and rate your new belief.',
    ],
    careNote: 'Stop if the exercise increases rumination; revisit when feeling more stable.',
  },
  {
    id: 'behavior-activation',
    title: 'Behavioral activation',
    group: 'Act',
    time: '5 minutes',
    description: 'Choose one small activity to reconnect with valued living.',
    source: 'VA Skills for Psychological Recovery · positive activities',
    sourceUrl: 'https://www.ptsd.va.gov/disaster_events/for_providers/skills_psych_recovery.asp',
    steps: [
      'List one activity you used to enjoy or found meaningful.',
      'Shrink it to the smallest manageable version.',
      'Schedule it for today at a specific time.',
      'Afterward, note what you experienced without judgment.',
    ],
    careNote: 'If completing the activity feels impossible, start with something even smaller.',
  },
  {
    id: 'paced-breathing',
    title: 'Breathe lower and slower',
    group: 'Settle',
    time: '2 minutes',
    description: 'Breathe from your belly instead of your chest to settle your system.',
    source: 'VA PTSD Coach Online · relax through breathing',
    sourceUrl: 'https://www.ptsd.va.gov/apps/ptsdcoachonline/tools/relax-through-breathing/index.html',
    steps: [
      'Sit or stand in a comfortable position. Rest one hand on your belly and one on your chest.',
      'Breathe in through your nose, letting the air move deep into your belly. The lower hand can rise while the upper one barely moves.',
      'Breathe out slowly and gently, without pushing. Let the belly fall on its own.',
      'Keep going at your own easy pace. If it feels effortful, let your breathing return to normal.',
    ],
    careNote: 'There is no need to take the deepest breath possible. Slower and lower beats bigger.',
  },
  {
    id: 'longer-exhale',
    title: 'Let the exhale run longer',
    group: 'Settle',
    time: '1 minute',
    description: 'A controlled, slightly longer out-breath can turn the volume down.',
    source: 'VA National Center for PTSD · physical strategies',
    sourceUrl: 'https://www.ptsd.va.gov/professional/treat/care/toolkits/provider/selfHelpPhysical.asp',
    steps: [
      'Breathe in through your nose at a comfortable pace.',
      'Breathe out through your mouth, letting the exhale take a little longer than the inhale.',
      'Repeat a few rounds without holding your breath or straining.',
      'Notice whether anything softened, even a little. Then let your breathing do its own thing.',
    ],
    careNote: 'If you feel lightheaded, breathe normally and try again later with a gentler pace.',
  },
  {
    id: 'muscle-release',
    title: 'Release the tension you are holding',
    group: 'Sensory',
    time: '4 minutes',
    description: 'Tense and release muscle groups one at a time to unwind physical stress.',
    source: 'VA Whole Health · progressive muscle relaxation',
    sourceUrl: 'https://www.va.gov/WHOLEHEALTHLIBRARY/docs/Progressive-Muscle-Relaxation.pdf',
    steps: [
      'Sit or lie down somewhere you will not be disturbed. Breathe in slowly.',
      'Pick an easy muscle group, like your hands. Tense it for about five seconds while breathing in.',
      'Let go all at once, breathing out. Notice the difference between tension and release.',
      'Move to another group, like shoulders, jaw, or feet. Finish whenever you like.',
    ],
    careNote: 'Never tense to the point of pain. Skip any area with an injury, and stop if you cramp or feel worse.',
  },
  {
    id: 'stress-signals',
    title: 'Map your early stress signals',
    group: 'Think',
    time: '3 minutes',
    description: 'Learn how stress shows up in your body, thoughts, and actions.',
    source: 'National Institute of Mental Health · I’m So Stressed Out',
    sourceUrl: 'https://www.nimh.nih.gov/health/publications/so-stressed-out-fact-sheet',
    steps: [
      'Think of the last few weeks. Where did stress show up first in your body, like jaw, stomach, or shoulders?',
      'What did your mind start doing, like rehearsing worst cases or snapping to conclusions?',
      'What did you start or stop doing, like avoiding people, scrolling, or skipping meals?',
      'Pick one early signal. Naming it early gives you a moment to choose a response instead of being swept up.',
    ],
    careNote: 'This is self-observation, not a diagnosis. If distress keeps building, reaching out for support is a strength.',
  },
  {
    id: 'move-a-minute',
    title: 'Put your body in motion',
    group: 'Act',
    time: '2 minutes',
    description: 'A short burst of movement can shift how stress sits in the body.',
    source: 'VA National Center for PTSD · physical strategies',
    sourceUrl: 'https://www.ptsd.va.gov/professional/treat/care/toolkits/provider/selfHelpPhysical.asp',
    steps: [
      'Choose a movement that fits right now: a walk to the end of the street, a stretch, standing up and sitting down a few times.',
      'Set a small target, like one minute. You are not exercising for results today.',
      'Move at a pace that lets you keep breathing through your nose.',
      'When you finish, take one slow breath and notice your body before going back to what you were doing.',
    ],
    careNote: 'Skip movements that cause pain. Any amount counts; more is not required.',
  },
  {
    id: 'plan-enjoyable',
    title: 'Plan one enjoyable thing',
    group: 'Act',
    time: '4 minutes',
    description: 'Give yourself something small to look forward to and make it real.',
    source: 'VA PTSD Coach Online · plan something enjoyable',
    sourceUrl: 'https://www.ptsd.va.gov/apps/ptsdcoachonline/tools/plan-something-enjoyable/pages/files/plan-something-enjoyable-worksheet.pdf',
    steps: [
      'Think of things you have enjoyed before, even slightly: music, a show, a food, a place, a person.',
      'Choose one. Make it specific and small enough to actually happen.',
      'Decide when and where. Put it in your calendar or tell someone if that helps.',
      'Afterward, notice what it was like. Planning again gets easier each time, whatever the outcome.',
    ],
  },
  {
    id: 'worry-window',
    title: 'Give worry an appointment',
    group: 'Cognitive',
    time: '6 minutes',
    description: 'Set a bounded time and place for worry so it takes over less of your day.',
    source: 'VA MIRECC · STOP WORRY self-help workbook',
    sourceUrl: 'https://www.mirecc.va.gov/visn16/docs/stop_worry_self-help_workbook.pdf',
    steps: [
      'Pick a short daily window, like fifteen minutes at a set time, in one set place. Not near bedtime.',
      'When a worry shows up outside that window, jot down a word or two for it and return your attention to what you were doing.',
      'In the window, review your list. Sort it: what has a next step you can take, and what is beyond your control?',
      'For one item with a next step, decide the smallest action. For the rest, practice letting the window close on time.',
    ],
    careNote: 'Postponing worry takes practice and rarely works perfectly. A worry that keeps returning deserves attention in the window, or a conversation with someone you trust.',
  },
  {
    id: 'balanced-day',
    title: 'Balance tomorrow’s load',
    group: 'Act',
    time: '5 minutes',
    description: 'Mix necessary, restoring, and meaningful time so the day does not drain you.',
    source: 'VA Skills for Psychological Recovery · positive activities',
    sourceUrl: 'https://www.ptsd.va.gov/disaster_events/for_providers/skills_psych_recovery.asp',
    steps: [
      'Sketch tomorrow lightly. Mark what is necessary, like work or errands.',
      'Mark at least one restoring slot, even ten minutes: rest, music, stepping outside.',
      'Mark one small meaningful slot, if you can: something connected to a value or a person.',
      'Look it over. If everything is necessary, protect the restoring slot first — it is what makes the rest doable.',
    ],
  },
  {
    id: 'reach-out-plan',
    title: 'Make a reaching-out plan',
    group: 'Connect',
    time: '5 minutes',
    description: 'Decide who you would contact, what you would say, and what you would ask for.',
    source: 'VA Skills for Psychological Recovery · reaching out',
    sourceUrl: 'https://www.ptsd.va.gov/disaster_events/for_providers/skills_psych_recovery.asp',
    steps: [
      'Name one or two people who have felt safe or steady before. They do not have to be perfect.',
      'Write one sentence you could actually send, like “Having a rough day. Could you check in tonight?”',
      'Decide what would help most: company, distraction, help with one task, or just telling someone.',
      'Keep the plan where you can find it. Reaching out is a skill, and it gets lighter with a script ready.',
    ],
  },
  {
    id: 'sleep-wind-down',
    title: 'Build a wind-down routine',
    group: 'Settle',
    time: '5 minutes',
    description: 'A short, repeatable pre-sleep routine tells your body the day is ending.',
    source: 'VA Mobile App · CBT-i Coach',
    sourceUrl: 'https://www.ptsd.va.gov/appvid/mobile/cbticoach_app_public.asp',
    steps: [
      'Pick a time tonight to start winding down, about half an hour before you want lights out.',
      'Choose two or three quiet steps in a row, like dimming lights, stretching, or reading something easy.',
      'Park tomorrow’s business: write down the one thing you do not want to forget, and leave it for morning.',
      'Keep screens out of the last stretch if you can, and repeat the same order nightly. The pattern is the point.',
    ],
    careNote: 'Ongoing sleep trouble is worth raising with a clinician. CBT-i Coach and similar programs can support that work.',
  },
];

const GROUPS = ['All tools', 'Saved for later', 'Settle', 'Think', 'Act', 'Connect', 'Sensory', 'Cognitive'] as const;

export default function ToolsPage() {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('All tools');
  const [active, setActive] = useState<Skill | null>(null);
  const [step, setStep] = useState(0);
  const favorites = usePracticeStore((state) => state.favorites);
  const feedback = usePracticeStore((state) => state.feedback);
  const toggleFavorite = usePracticeStore((state) => state.toggleFavorite);
  const setFeedback = usePracticeStore((state) => state.setFeedback);
  const practiceRef = useRef<HTMLElement>(null);
  const stickyDefaultColor = useProfileStore((state) => state.ui.noteColor);
  const stickyEnabled = useProfileStore((state) => state.ui.stickyNotesEnabled);
  const updateUiPrefs = useProfileStore((state) => state.updateUi);
  const addStickyNote = useStickyNotesStore((state) => state.addNote);
  const [noteSaved, setNoteSaved] = useState(false);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return SKILLS.filter((skill) => {
      const matchesGroup = group === 'All tools'
        || (group === 'Saved for later' ? favorites.includes(skill.id) : skill.group === group);
      // Search across the whole practice, not just the summary card, so
      // phrases like "sleep" or "worry" match practices that mention them
      // in their steps or source.
      const haystack = `${skill.title} ${skill.group} ${skill.description} ${skill.steps.join(' ')} ${skill.source}`;
      const matchesQuery = !needle || haystack.toLowerCase().includes(needle);
      return matchesGroup && matchesQuery;
    });
  }, [favorites, group, query]);

  const begin = (skill: Skill) => {
    setActive(skill);
    setStep(0);
    setNoteSaved(false);
    window.setTimeout(() => practiceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };

  const savePracticeNote = () => {
    if (!active) return;
    const lines = [`Practice: ${active.title} (${active.time})`];
    if (feedback[active.id] === 'helped') lines.push('This one helped.');
    if (feedback[active.id] === 'not_for_me') lines.push('Not for me right now.');
    if (!stickyEnabled) updateUiPrefs({ stickyNotesEnabled: true });
    addStickyNote(lines.join('\n'), stickyDefaultColor);
    setNoteSaved(true);
  };

  const next = () => {
    if (!active) return;
    setStep((current) => Math.min(current + 1, active.steps.length));
  };

  useEffect(() => {
    const skill = SKILLS.find((item) => item.id === window.location.hash.slice(1));
    if (!skill) return;
    // The initial hash is browser state; select its practice after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActive(skill);
    window.setTimeout(() => practiceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  }, []);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-7 p-1 sm:p-2">
      <header className="space-y-3">
        <p className="hw-label">Tools for the moment you’re in</p>
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-slate-100 sm:text-4xl">
          A little support, right when you need it.
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
          Choose a short guided practice. The exercises and instructions run on your device and are available offline after the app is loaded.
        </p>
        <div className="inline-flex items-center gap-2 rounded-full border border-win/20 bg-win/5 px-3 py-1.5 text-xs text-win">
          <span className="h-1.5 w-1.5 rounded-full bg-win" />
          No account or connection needed for these tools
        </div>
        <p className="max-w-2xl text-xs leading-relaxed text-slate-500">
          Practice pack 1.1.0. These practices link to public self-help sources, mainly from the U.S. Department of Veterans Affairs and the National Institute of Mental Health. Re-Hardwire adaptations have not yet received independent clinical review, and these organizations do not endorse this app. Practice saves and feedback stay on this device.
        </p>
      </header>

      <section aria-label="Find a practice" className="hw-panel space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="relative block w-full sm:max-w-sm">
            <span className="sr-only">Search guided practices</span>
            <Icon name="activity" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="What would help right now?"
              className="hw-focus w-full rounded-lg border border-edgesoft bg-void/70 py-2.5 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-600"
            />
          </label>
          <p className="text-xs text-slate-500">Pick what feels right. You can stop or switch at any time. {favorites.length} saved for later.</p>
        </div>

        <div className="flex flex-wrap gap-2" aria-label="Filter by kind of support">
          {GROUPS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setGroup(item)}
              aria-pressed={group === item}
              className={[
                'hw-focus min-h-10 rounded-full border px-4 py-2 text-xs transition-colors',
                group === item
                  ? 'border-signal-500/40 bg-signal-500/10 text-signal-300'
                  : 'border-edgesoft bg-panelsoft/50 text-slate-400 hover:text-slate-200',
              ].join(' ')}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((skill) => (
            <article id={skill.id} key={skill.id} className="hw-card flex flex-col p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <span className="rounded-full border border-signal-500/10 bg-signal-500/8 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-signal-300">{skill.group}</span>
                <span className="rounded-full border border-white/[0.06] bg-white/[0.025] px-2.5 py-1 font-mono text-[10px] text-slate-500">{skill.time}</span>
              </div>
              <h2 className="text-base font-semibold tracking-tight text-slate-100">{skill.title}</h2>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-slate-400">{skill.description}</p>
              <button
                type="button"
                aria-pressed={favorites.includes(skill.id)}
                onClick={() => toggleFavorite(skill.id)}
                className="hw-focus mt-3 min-h-9 self-start rounded-lg px-2.5 py-1.5 text-xs text-slate-400 hover:bg-panelsoft hover:text-signal-300"
              >
                {favorites.includes(skill.id) ? 'Saved for later · Remove' : 'Save for later'}
              </button>
              <button
                type="button"
                onClick={() => begin(skill)}
                aria-expanded={active?.id === skill.id}
                className="hw-focus mt-4 inline-flex min-h-10 items-center gap-2 self-start rounded-xl px-3 py-2 text-sm font-medium text-signal-300 transition-colors hover:bg-signal-500/10"
              >
                {active?.id === skill.id ? 'Restart practice' : 'Start practice'}
                <Icon name="chevron" size={14} className="rotate-0" />
              </button>
            </article>
          ))}
          {filtered.length === 0 && (
            <p className="col-span-full rounded-lg border border-dashed border-edgesoft p-5 text-sm text-slate-500">
              No practice matches that search. Try a shorter phrase or choose another filter.
            </p>
          )}
        </div>
      </section>

      {active && (
        <section ref={practiceRef} id="guided-practice" tabIndex={-1} aria-labelledby="practice-title" className="hw-panel scroll-mt-24 overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-edge/70 px-4 py-4 sm:px-6">
            <div>
              <p className="hw-label">Guided practice · {active.group.toLowerCase()} · {active.time}</p>
              <h2 id="practice-title" className="mt-1 text-xl font-semibold text-slate-100">{active.title}</h2>
            </div>
            <button type="button" onClick={() => setActive(null)} className="hw-focus rounded-lg px-3 py-1.5 text-xs text-slate-500 hover:bg-panelsoft hover:text-slate-200">Close</button>
          </div>

          <div className="px-4 py-5 sm:px-6 sm:py-7">
            {step < active.steps.length ? (
              <div aria-live="polite" aria-atomic="true">
                <div className="mb-5 flex items-center gap-2" aria-label={`Step ${step + 1} of ${active.steps.length}`}>
                  {active.steps.map((_, index) => (
                    <span key={index} className={['h-1.5 flex-1 rounded-full', index <= step ? 'bg-signal-400' : 'bg-edgesoft'].join(' ')} />
                  ))}
                </div>
                <p className="font-mono text-xs uppercase tracking-[0.16em] text-slate-500">Step {step + 1} of {active.steps.length}</p>
                <p className="mt-3 max-w-2xl text-lg leading-relaxed text-slate-100 sm:text-xl">{active.steps[step]}</p>
                {active.careNote && <p className="mt-4 max-w-2xl text-xs leading-relaxed text-slate-500">{active.careNote}</p>}
                <div className="mt-7 flex flex-wrap gap-2">
                  {step > 0 && <button type="button" onClick={() => setStep((current) => current - 1)} className="hw-focus rounded-lg border border-edgesoft px-4 py-2.5 text-sm text-slate-300 hover:bg-panelsoft">Back</button>}
                  <button type="button" onClick={next} className="hw-focus inline-flex items-center gap-2 rounded-lg bg-signal-500 px-4 py-2.5 text-sm font-semibold text-void transition-colors hover:bg-signal-400">
                    {step === active.steps.length - 1 ? 'Finish practice' : 'Continue'}
                    <Icon name="chevron" size={15} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="max-w-2xl space-y-4">
                <p className="hw-label">Practice complete</p>
                <h3 className="text-xl font-semibold text-slate-100">Take a moment to notice what you need next.</h3>
                <p className="text-sm leading-relaxed text-slate-400">There is no right result. You can try another tool, pause here, or reach out to someone you trust.</p>
                <div className="space-y-2 rounded-xl border border-edgesoft bg-panelsoft/40 p-3">
                  <p className="text-xs font-medium text-slate-300">Would you like to keep a note for yourself?</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" aria-pressed={feedback[active.id] === 'helped'} onClick={() => setFeedback(active.id, 'helped')} className="hw-focus min-h-10 rounded-lg border border-edgesoft px-3 py-2 text-xs text-slate-300 hover:bg-panelsoft">This helped</button>
                    <button type="button" aria-pressed={feedback[active.id] === 'not_for_me'} onClick={() => setFeedback(active.id, 'not_for_me')} className="hw-focus min-h-10 rounded-lg border border-edgesoft px-3 py-2 text-xs text-slate-300 hover:bg-panelsoft">Not for me</button>
                  </div>
                  <p className="text-[11px] text-slate-600" aria-live="polite">{feedback[active.id] ? 'Your note is saved only on this device.' : 'Optional. This is not sent to a clinician or service.'}</p>
                </div>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={savePracticeNote}
                    disabled={noteSaved}
                    className="hw-focus inline-flex min-h-10 items-center gap-2 rounded-lg border border-edgesoft px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:border-signal-500/40 hover:text-signal-300 disabled:opacity-60"
                  >
                    <Icon name="note" size={13} />
                    {noteSaved ? 'Saved to your sticky notes' : 'Save a sticky note about this'}
                  </button>
                  {noteSaved && <p className="text-[11px] text-slate-600" aria-live="polite">Open the notes overlay (bottom-right) to edit it. Sticky notes stay on this device.</p>}
                </div>
                <button type="button" onClick={() => { setActive(null); setStep(0); setNoteSaved(false); }} className="hw-focus rounded-lg border border-edgesoft px-4 py-2 text-sm text-slate-300 hover:bg-panelsoft">Choose another tool</button>
              </div>
            )}
          </div>

          <div className="border-t border-edge/70 bg-panelsoft/25 px-4 py-3 sm:px-6">
            <p className="text-[11px] leading-relaxed text-slate-600">
              Adapted from public self-help resources: <a className="hw-focus rounded text-slate-400 underline decoration-slate-600 underline-offset-2 hover:text-signal-300" href={active.sourceUrl} target="_blank" rel="noreferrer">{active.source}</a>. Re-Hardwire is not affiliated with or endorsed by these organizations.
            </p>
          </div>
        </section>
      )}

      <aside className="rounded-xl border border-alarm/20 bg-alarm/5 p-4 sm:p-5" aria-label="Crisis support">
        <p className="text-sm font-semibold text-slate-100">Need urgent support?</p>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-400">
          These self-guided tools are not crisis care or a replacement for counseling. If you are in immediate danger, contact local emergency services. In the U.S., call or text 988 for free, confidential emotional crisis support. A phone or data connection is required.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href="tel:988" className="hw-focus inline-flex items-center rounded-lg border border-alarm/30 bg-alarm/10 px-3 py-2 text-sm font-medium text-alarm hover:bg-alarm/15">Call 988</a>
          <a href="sms:988" className="hw-focus inline-flex items-center rounded-lg border border-edgesoft bg-panelsoft/70 px-3 py-2 text-sm font-medium text-slate-300 hover:text-slate-100">Text 988</a>
          <Link href="/support-plan" className="hw-focus inline-flex items-center rounded-lg border border-edgesoft bg-panelsoft/70 px-3 py-2 text-sm font-medium text-slate-300 hover:text-slate-100">Open my offline support plan</Link>
          <Link href="/chat" className="hw-focus inline-flex items-center rounded-lg px-3 py-2 text-sm text-slate-400 hover:bg-panelsoft hover:text-slate-200">Open coach chat</Link>
        </div>
        <p className="mt-3 text-[11px] text-slate-600"><a className="hw-focus rounded underline underline-offset-2 hover:text-slate-300" href="https://988lifeline.org/about/" target="_blank" rel="noreferrer">About the 988 Lifeline</a></p>
      </aside>

      <footer className="text-[11px] leading-relaxed text-slate-600">
        These brief practices are adapted from public self-help materials published by the U.S. Department of Veterans Affairs and the National Institute of Mental Health. They are educational self-help, not therapy, diagnosis, or a treatment plan. A skill may not suit every person or situation; stop if it makes things harder.
      </footer>
    </div>
  );
}
