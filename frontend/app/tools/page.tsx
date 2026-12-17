'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon, type IconName } from '@/components/ui/Icon';
import { CbtReframingWorksheet } from '@/components/cbt/CbtReframingWorksheet';
import { usePracticeStore } from '@/state/usePracticeStore';
import { useProfileStore } from '@/state/useProfileStore';
import { useStickyNotesStore } from '@/state/useStickyNotesStore';
import { UrgeSurfingTimer } from '@/components/tools/UrgeSurfingTimer';
import { OppositeActionCoach } from '@/components/tools/OppositeActionCoach';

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
    id: 'kind-self-talk',
    title: 'Soften the voice in your head',
    group: 'Think',
    time: '3 minutes',
    description: 'Notice harsh self-talk and try a kinder, still-honest way to speak to yourself.',
    source: 'VA National Center for PTSD · helpful thinking',
    sourceUrl: 'https://www.ptsd.va.gov/disaster_events/for_everyone/helpful_thinking.asp',
    steps: [
      'Catch one sentence you have been saying to yourself, in your own words.',
      'Ask: would I say this, this way, to someone I care about on a hard day?',
      'If not, try a version that is kinder but still true: name the difficulty, then name one thing you are doing to get through it.',
      'Repeat the kinder version once, slowly. It does not need to feel deeply true yet to be worth practicing.',
    ],
    careNote: 'If self-critical thoughts are constant or feel unsafe, that is worth bringing to a professional you can reach.',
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
    id: 'five-senses',
    title: 'Sweep through your five senses',
    group: 'Sensory',
    time: '3 minutes',
    description: 'Step through sight, sound, touch, smell, and taste to settle into the present.',
    source: 'VA PTSD Coach Online · be in the moment',
    sourceUrl: 'https://www.ptsd.va.gov/apps/ptsdcoachonline/tools/be-in-the-moment/pages/page-1.html',
    steps: [
      'Look around slowly and name five things you can see. Take your time with each one.',
      'Notice four things you can feel: clothing, air, the surface under your hands or feet.',
      'Listen for three sounds, near or far. You do not have to name them precisely.',
      'Notice two things you can smell, or two smells you remember liking.',
      'Name one thing you can taste, even just the inside of your mouth. Take one slow breath to finish.',
    ],
    careNote: 'If any sense brings up something hard to notice, move to the next one or stop the practice.',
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
    id: 'body-scan',
    title: 'Scan through the body, head to toe',
    group: 'Sensory',
    time: '6 minutes',
    description: 'Move attention slowly through your body, noticing without fixing anything.',
    source: 'VA Whole Health · body scan handout',
    sourceUrl: 'https://www.va.gov/WHOLEHEALTH/Veteran-Handouts/docs/MindAwarePract-508Final-9-4-2018.pdf',
    steps: [
      'Lie down or sit comfortably. Let your eyes close if that feels okay, or soften your gaze.',
      'Start at the top of your head. Notice whatever is there: warmth, pressure, tingling, or nothing much.',
      'Move attention slowly downward — face, jaw, shoulders, arms — spending a few easy breaths on each area.',
      'Continue through chest, belly, hips, and legs, all the way to your feet. You are noticing, not changing.',
      'If your mind wanders, that is normal. Walk attention back to the last place you remember.',
      'Finish by feeling the body as a whole for a few breaths, then open your eyes and stretch if you like.',
    ],
    careNote: 'If focusing on the body increases distress, skip areas that feel unsafe or choose another practice. You can stop at any point.',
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
    id: 'mindful-walk',
    title: 'Take a noticing walk',
    group: 'Act',
    time: '5 minutes',
    description: 'Walk at an easy pace with attention on your feet, breath, and surroundings.',
    source: 'VA Mobile App · Mindfulness Coach',
    sourceUrl: 'https://www.ptsd.va.gov/appvid/mobile/mindfulcoach_app.asp',
    steps: [
      'Step outside or walk a hallway at an easy pace. No destination needed.',
      'Bring attention to your feet: the lift, the step, the contact with the ground.',
      'Widen your attention to sounds and sights as you pass them, without following any of them.',
      'When your mind pulls ahead to plans or back to worries, come back to the next step.',
      'Finish by standing still for one breath and noticing how your body feels.',
    ],
    careNote: 'Walk only where it is safe to pay partial attention. Skip this if walking is painful or difficult today.',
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
    id: 'gratitude-three',
    title: 'Catch three good things',
    group: 'Act',
    time: '4 minutes',
    description: 'Write down three things that went okay or felt good, however small.',
    source: 'VA Whole Health · creating a gratitude practice',
    sourceUrl: 'https://www.va.gov/WHOLEHEALTHLIBRARY/tools/creating-gratitude-practice.asp',
    steps: [
      'Look back over today, or the last few days. Good can be small: a warm drink, a message, a moment of quiet.',
      'Write down three things that were okay, good, or meaningful. One is enough if that is what comes.',
      'For one of them, add a line about why it mattered or who was part of it.',
      'Notice how it feels to reread them. If nothing feels different, that is fine — the practice is the noticing.',
    ],
    careNote: 'This is not about forcing positivity. If the day was heavy, it is honest to write that too.',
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
    id: 'urge-surfing',
    title: 'Ride out an urge',
    group: 'Settle',
    time: '1–5 minutes',
    description: 'Notice an urge as a changing experience, without needing to obey it or force it away.',
    source: 'Dartmouth Health · Urge Surfing',
    sourceUrl: 'https://www.dartmouth-hitchcock.org/sites/default/files/2021-03/urge-surfing.pdf',
    steps: [
      'Check safety first. If this urge involves immediate danger, self-harm, overdose risk, or possible withdrawal, stop here and seek timely human or medical support.',
      'Choose an urge that feels safe to observe right now. You can skip rating it or stop at any point.',
      'Start the optional timer, or simply pause for a few comfortable breaths. Keep your eyes open if that feels steadier.',
      'Notice what is happening in the body in plain terms: perhaps pressure, warmth, movement, or a thought. You do not need to act on it or make it disappear.',
      'Watch for any change in intensity or shape. An urge can rise, ease, or return; there is no required outcome.',
      'When you are ready, look around and decide what would support your safety and values next. That might be creating distance from a cue, contacting someone, or ending the exercise.',
    ],
    careNote: 'This is a brief self-help exercise, not treatment for substance use or withdrawal. Do not use it instead of emergency help, prescribed care, or a safety plan.',
  },
  {
    id: 'opposite-action-coach',
    title: 'Choose an opposite action',
    group: 'Act',
    time: '4 minutes',
    description: 'Check the facts and choose a small, safe action when an emotion’s urge does not fit the situation or your goals.',
    source: 'DBT Tools · Opposite Action Skill',
    sourceUrl: 'https://dbt.tools/emotional_regulation/opposite-action.php',
    steps: [
      'Name the emotion and the action it is urging you toward. Keep it brief; you do not have to write a detailed story.',
      'Check the facts: does the emotion fit what is happening, and would following the urge protect your safety and values?',
      'If the emotion fits the facts, respond to the situation and keep any needed boundary. Opposite action is not a rule to ignore danger.',
      'If the emotion does not fit, choose one small action in the opposite direction that still feels safe and respectful of your limits.',
      'Try the action gently and notice what happens. You can pause, change course, or ask a trusted person for support.',
    ],
    careNote: 'Do not use this exercise to approach a real threat, dismiss harm, force contact, or override a boundary. If you are unsure, pause and seek support.',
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
  {
    id: 'task-thaw',
    title: 'Thaw the frozen task',
    group: 'Act',
    time: '2 minutes',
    description: 'Break the paralysis on a task you keep avoiding by shrinking the first step until it is trivial.',
    source: 'VA Skills for Psychological Recovery · positive activities',
    sourceUrl: 'https://www.ptsd.va.gov/disaster_events/for_providers/skills_psych_recovery.asp',
    steps: [
      'Name the task and the dread in one honest sentence each — no editing.',
      'Shrink it: what is the two-minute version? Opening the document counts. Writing one line counts.',
      'Set a two-minute timer and do only that version.',
      'When it rings, you are allowed to stop. Notice what happened: starting was the expensive part, and it is behind you now.',
    ],
  },
  {
    id: 'self-compassion-break',
    title: 'Self-compassion break',
    group: 'Think',
    time: '3 minutes',
    description: 'Three sentences and one gesture for the moments you would never talk to a friend that way.',
    source: 'VA Mobile App · Mindfulness Coach',
    sourceUrl: 'https://www.ptsd.va.gov/appvid/mobile/mindfulcoach_app.asp',
    steps: [
      'Say what is true: “This is a moment of struggle. This hurts.”',
      'Say what is human: “Other people feel this too. I am not the only one.”',
      'Put a hand where you feel the stress — chest, stomach, face — and say something kind: “May I be patient with myself now.”',
      'If kindness feels out of reach, aim for neutral: “May I get through this next hour.” That still counts.',
    ],
    careNote: 'Self-criticism that feels constant or unsafe is worth bringing to a professional you trust.',
  },
  {
    id: 'digital-sunset',
    title: 'Digital sunset',
    group: 'Settle',
    time: '4 minutes',
    description: 'Give screens a curfew tonight so your brain gets a real off-ramp from the day.',
    source: 'VA Mobile App · CBT-i Coach',
    sourceUrl: 'https://www.ptsd.va.gov/appvid/mobile/cbticoach_app_public.asp',
    steps: [
      'Pick tonight’s screen curfew — thirty to sixty minutes before you want to sleep.',
      'Choose what fills the gap first, so the phone is not the default: a shower, a book, tomorrow’s clothes laid out.',
      'Set the devices down somewhere charging, out of arm’s reach from the bed.',
      'If you slip, notice it without a verdict and start the sunset again tomorrow. Routines are rebuilt, not resumed.',
    ],
  },
  {
    id: 'leaves-on-a-stream',
    title: 'Leaves on a stream',
    group: 'Think',
    time: '5 minutes',
    description: 'Set each thought on a leaf and let the stream carry it — practice seeing thoughts instead of arguing with them.',
    source: 'VA Mobile App · Mindfulness Coach',
    sourceUrl: 'https://www.ptsd.va.gov/appvid/mobile/mindfulcoach_app.asp',
    steps: [
      'Picture a slow stream. Leaves drift by at their own pace.',
      'Place each thought that shows up on a leaf — “I’ll never finish this,” the grocery list, all of it.',
      'Watch it float out of sight. If a thought sticks or returns, that is normal: place it on a new leaf.',
      'If no thoughts come, watch the stream. If you drift off, notice and come back. The practice is the returning.',
    ],
    careNote: 'If distressing images keep arriving, pause and switch to a grounding practice, or stop for today.',
  },
  {
    id: 'cold-water-reset',
    title: 'Cold water reset',
    group: 'Sensory',
    time: '1 minute',
    description: 'Use cold water on your hands and face to interrupt a rising panic or anger spike with a body-first signal.',
    source: 'VA National Center for PTSD · grounding',
    sourceUrl: 'https://www.ptsd.va.gov/disaster_events/for_everyone/selfcare_after_disaster.asp',
    steps: [
      'Run cold water over your wrists and the backs of your hands for thirty seconds. Focus on the exact sensation.',
      'Splash cool water on your face, or hold a cold glass or can against your cheeks and neck.',
      'Breathe out slowly while you do it — the exhale does half the work.',
      'Finish by naming five things you can see. The spike has been interrupted twice: body and attention.',
    ],
    careNote: 'Skip ice-cold water if you have a heart condition or if intense cold has triggered panic before. This is an interrupt, not a treatment.',
  },
  {
    id: 'rain-practice',
    title: 'RAIN practice',
    group: 'Settle',
    time: '5 minutes',
    description: 'Meet a difficult moment with noticing, room to feel, gentle curiosity, and care.',
    source: 'Tara Brach · RAIN practice',
    sourceUrl: 'https://www.tarabrach.com/rain/',
    steps: [
      'Recognize what is here. Name the feeling or experience in a few words, without needing to explain it.',
      'Allow it to be present for this moment. You do not have to like it, solve it, or make it go away.',
      'Investigate gently: what do you notice in your body, and what might you need right now? Stay with only what feels manageable.',
      'Nurture yourself with a supportive phrase or small action, such as “I can take this one step at a time.”',
      'Look around and reconnect with the room. Choose what would feel supportive next, including stopping here.',
    ],
    careNote: 'You do not need to revisit traumatic details. Skip the investigation or stop if this increases distress; open your eyes and use a grounding practice instead.',
  },
  {
    id: 'morning-light-anchor',
    title: 'Morning light anchor',
    group: 'Act',
    time: '5 minutes',
    description: 'Pair ordinary daylight with easy movement as a gentle, repeatable start-of-day cue.',
    source: 'NIGMS · Circadian rhythms',
    sourceUrl: 'https://www.nigms.nih.gov/education/fact-sheets/Pages/circadian-rhythms.aspx',
    steps: [
      'Choose a regular time after waking that feels realistic. Treat it as a gentle cue, not a strict target.',
      'If it is safe and comfortable, spend a few minutes outside in ordinary daylight. Never look directly at the sun; a bright window is another option.',
      'Pair the light with movement that works for you: a short walk, a stretch, or simply standing comfortably.',
      'Repeat the small sequence when you can. If daylight or movement is not accessible today, choose another comfortable morning cue.',
    ],
    careNote: 'This is a routine idea, not bright-light therapy or treatment. Adapt it for your safety, mobility, and weather; ask a clinician before using prescribed light-therapy equipment.',
  },
];

const GROUPS = ['All tools', 'Saved for later', 'Settle', 'Think', 'Act', 'Connect', 'Sensory', 'Cognitive'] as const;

/**
 * Curated sequences that chain existing practices into one sitting. Each path
 * is three short practices, ordered so the earlier ones settle the system
 * before the later ones ask for more focus. Practices stay individually
 * startable; a path is only a suggested order.
 */
type GuidedPath = {
  id: string;
  title: string;
  description: string;
  icon: IconName;
  practiceIds: string[];
};

const GUIDED_PATHS: GuidedPath[] = [
  {
    id: 'steady-five',
    title: 'Steady in five minutes',
    description: 'For the spike: sweep your senses, slow one exhale, then reach toward one person.',
    icon: 'activity',
    practiceIds: ['five-senses', 'longer-exhale', 'connection'],
  },
  {
    id: 'loop-wont-stop',
    title: 'When the loop won’t stop',
    description: 'For a thought that keeps circling: note it, question it, then soften the voice around it.',
    icon: 'refresh',
    practiceIds: ['mindful-noting', 'cognitive-challenge', 'kind-self-talk'],
  },
  {
    id: 'close-the-day',
    title: 'Close the day',
    description: 'An evening off-ramp: park the worries, wind the body down, then drift through a body scan.',
    icon: 'moon',
    practiceIds: ['worry-window', 'sleep-wind-down', 'body-scan'],
  },
];

const GROUP_ACCENTS: Record<Skill['group'], { badge: string }> = {
  Settle: { badge: 'border-signal-400/20 bg-signal-500/10 text-signal-300' },
  Think: { badge: 'border-pulse-400/20 bg-pulse-500/10 text-pulse-300' },
  Act: { badge: 'border-win/25 bg-win/10 text-win' },
  Connect: { badge: 'border-warmth/25 bg-warmth/10 text-warmth' },
  Sensory: { badge: 'border-flux-400/20 bg-flux-400/10 text-flux-300' },
  Cognitive: { badge: 'border-ember-400/20 bg-ember-400/10 text-ember-300' },
};

export default function ToolsPage() {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('All tools');
  const [active, setActive] = useState<Skill | null>(null);
  const [step, setStep] = useState(0);
  // A guided path chains three practices into one sitting. While a path is
  // active, finishing one practice offers the next; leaving the player or
  // starting a practice directly clears it.
  const [path, setPath] = useState<GuidedPath | null>(null);
  const [pathIndex, setPathIndex] = useState(0);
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

  const nextPracticeInPath = path && pathIndex < path.practiceIds.length - 1
    ? SKILLS.find((skill) => skill.id === path.practiceIds[pathIndex + 1])
    : undefined;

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

  const begin = (skill: Skill, fromPath?: { path: GuidedPath; index: number }) => {
    setActive(skill);
    setStep(0);
    setNoteSaved(false);
    if (fromPath) {
      setPath(fromPath.path);
      setPathIndex(fromPath.index);
    } else {
      setPath(null);
      setPathIndex(0);
    }
    window.setTimeout(() => practiceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };

  const startPath = (guidedPath: GuidedPath) => {
    const first = SKILLS.find((skill) => skill.id === guidedPath.practiceIds[0]);
    if (first) begin(first, { path: guidedPath, index: 0 });
  };

  const continuePath = () => {
    if (!path || !nextPracticeInPath) return;
    begin(nextPracticeInPath, { path, index: pathIndex + 1 });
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
    setPath(null);
    setPathIndex(0);
    setActive(skill);
    window.setTimeout(() => practiceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  }, []);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-7 p-1 sm:p-2">
      <header className="relative isolate space-y-3">
        <div aria-hidden="true" className="pointer-events-none absolute -right-6 -top-10 hidden items-center justify-center sm:flex">
          <div className="hw-orb h-36 w-36">
            <span className="hw-orb-ring h-28 w-28" />
            <span className="hw-orb-ring h-36 w-36" style={{ animationDelay: '1.2s' }} />
            <span className="hw-orb-core h-16 w-16" />
          </div>
        </div>
        <p className="hw-label">Tools for the moment you’re in</p>
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-slate-100 sm:text-4xl">
          A little support, <span className="hw-gradient-text">right when you need it.</span>
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
          Choose a short guided practice, or follow a guided path that chains a few together. The exercises and instructions run on your device and are available offline after the app is loaded.
        </p>
        <div className="inline-flex items-center gap-2 rounded-full border border-win/20 bg-win/5 px-3 py-1.5 text-xs text-win">
          <span className="h-1.5 w-1.5 rounded-full bg-win" />
          No account or connection needed for these tools
        </div>
        <p className="max-w-2xl text-xs leading-relaxed text-slate-500">
          Practice pack 1.3.0. These practices link to public self-help sources, mainly from the U.S. Department of Veterans Affairs and the National Institute of Mental Health. Re-Hardwire adaptations have not yet received independent clinical review, and these organizations do not endorse this app. Practice saves and feedback stay on this device.
        </p>
      </header>

      <section aria-label="Guided paths" className="hw-panel space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="hw-label">Guided paths</p>
            <h2 className="mt-1 text-base font-semibold tracking-tight text-slate-100">Three practices, in a helpful order.</h2>
          </div>
          <p className="text-xs text-slate-500">Each path chains three short practices. You can step off at any point.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {GUIDED_PATHS.map((guidedPath) => {
            const pathSteps = guidedPath.practiceIds
              .map((id) => SKILLS.find((skill) => skill.id === id))
              .filter((skill): skill is Skill => Boolean(skill));
            const isRunning = path?.id === guidedPath.id && active !== null;
            return (
              <article
                key={guidedPath.id}
                className={[
                  'hw-card flex flex-col p-4',
                  isRunning ? 'border-signal-400/35 shadow-glow-soft' : '',
                ].join(' ')}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-signal-400/15 bg-signal-500/10 text-signal-300">
                    <Icon name={guidedPath.icon} size={17} />
                  </span>
                  {isRunning && (
                    <span className="rounded-full border border-signal-400/25 bg-signal-500/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-signal-300">running</span>
                  )}
                </div>
                <h3 className="text-sm font-semibold tracking-tight text-slate-100">{guidedPath.title}</h3>
                <p className="mt-1.5 flex-1 text-xs leading-relaxed text-slate-400">{guidedPath.description}</p>
                <ol className="mt-3 space-y-1.5" aria-label={`Practices in ${guidedPath.title}`}>
                  {pathSteps.map((skill, index) => (
                    <li key={skill.id} className="flex items-center gap-2 text-[11px] text-slate-500">
                      <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border border-edgesoft bg-void/60 font-mono text-[9px] text-slate-400">{index + 1}</span>
                      <span className="truncate">{skill.title}</span>
                      <span className="ml-auto shrink-0 font-mono text-[10px] text-slate-600">{skill.time.replace(' minutes', 'm').replace(' minute', 'm')}</span>
                    </li>
                  ))}
                </ol>
                <button
                  type="button"
                  onClick={() => startPath(guidedPath)}
                  className="hw-focus mt-4 inline-flex min-h-10 items-center gap-2 self-start rounded-xl border border-signal-400/20 bg-signal-500/10 px-3 py-2 text-xs font-semibold text-signal-300 transition-colors hover:bg-signal-500/20"
                >
                  <Icon name="play" size={12} />
                  {isRunning ? 'Restart path' : 'Start path'}
                </button>
              </article>
            );
          })}
        </div>
      </section>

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
          {filtered.map((skill, index) => (
            <article
              id={skill.id}
              key={skill.id}
              className="hw-card animate-fade-up flex flex-col p-4 sm:p-5"
              style={{ animationDelay: `${Math.min(index * 35, 280)}ms` }}
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <span className={`rounded-full border px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.12em] ${GROUP_ACCENTS[skill.group].badge}`}>{skill.group}</span>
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
                    <span key={index} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-edgesoft">
                      {index <= step && (
                        <span
                          className={[
                            'absolute inset-0 rounded-full',
                            index < step ? 'bg-signal-400' : 'bg-gradient-to-r from-signal-400 to-pulse-400',
                          ].join(' ')}
                        />
                      )}
                      {index === step && step < active.steps.length - 1 && (
                        <span className="absolute inset-y-0 w-1/3 animate-sweep rounded-full bg-white/25" />
                      )}
                    </span>
                  ))}
                </div>
                <div className="flex items-start gap-3">
                  <span aria-hidden="true" className="hw-orb mt-1 h-11 w-11 shrink-0">
                    <span className="hw-orb-ring h-9 w-9" />
                    <span className="hw-orb-core h-6 w-6" />
                  </span>
                  <div>
                    <p className="font-mono text-xs uppercase tracking-[0.16em] text-slate-500">
                      Step {step + 1} of {active.steps.length}
                      {path && <span aria-hidden="true"> · </span>}
                      {path && <span className="normal-case tracking-normal text-slate-400">{path.title} · practice {pathIndex + 1} of {path.practiceIds.length}</span>}
                    </p>
                    <p className="mt-3 max-w-2xl text-lg leading-relaxed text-slate-100 sm:text-xl">{active.steps[step]}</p>
                  </div>
                </div>
                {active.careNote && <p className="mt-4 max-w-2xl text-xs leading-relaxed text-slate-500">{active.careNote}</p>}
                {active.id === 'urge-surfing' && step >= 2 && <UrgeSurfingTimer />}
                {active.id === 'opposite-action-coach' && <OppositeActionCoach />}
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
                {path && (
                  <div className="flex items-center gap-3 rounded-xl border border-signal-400/15 bg-signal-500/[0.06] p-3" aria-label={`Guided path: ${path.title}, ${pathIndex + 1} of ${path.practiceIds.length} practices complete`}>
                    <span className="flex items-center gap-1.5" aria-hidden="true">
                      {path.practiceIds.map((id, index) => (
                        <span key={id} className={['h-1.5 w-6 rounded-full', index <= pathIndex ? 'bg-gradient-to-r from-signal-400 to-pulse-400' : 'bg-edgesoft'].join(' ')} />
                      ))}
                    </span>
                    <p className="text-xs text-slate-400"><span className="font-medium text-slate-200">{path.title}</span> · {pathIndex + 1} of {path.practiceIds.length} done</p>
                  </div>
                )}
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
                <div className="flex flex-wrap items-center gap-2">
                  {nextPracticeInPath && (
                    <button
                      type="button"
                      onClick={continuePath}
                      className="hw-focus inline-flex min-h-10 items-center gap-2 rounded-lg bg-signal-500 px-4 py-2.5 text-sm font-semibold text-void shadow-glow-soft transition-colors hover:bg-signal-400"
                    >
                      Continue path: {nextPracticeInPath.title}
                      <Icon name="chevron" size={14} />
                    </button>
                  )}
                  {!nextPracticeInPath && path && (
                    <p className="inline-flex items-center gap-2 rounded-lg border border-pulse-400/20 bg-pulse-500/10 px-3 py-2 text-xs font-medium text-pulse-300">
                      <Icon name="sparkle" size={13} />
                      Path complete — {path.title}. Nice work seeing it through.
                    </p>
                  )}
                  <button type="button" onClick={() => { setActive(null); setStep(0); setNoteSaved(false); setPath(null); setPathIndex(0); }} className="hw-focus rounded-lg border border-edgesoft px-4 py-2 text-sm text-slate-300 hover:bg-panelsoft">Choose another tool</button>
                </div>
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

      <section aria-label="Guided worksheet" className="hw-panel space-y-3 p-4 sm:p-5">
        <div>
          <p className="hw-label">Sit down with a thought</p>
          <h2 className="mt-1 text-base font-semibold tracking-tight text-slate-100">Cognitive reframing worksheet</h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
            An interactive version of the helpful-thinking framework: catch an automatic thought,
            match it to the pattern it follows, and write the balanced alternative. Everything you
            type stays in this form on your device — nothing is saved or sent when you leave.
          </p>
        </div>
        <CbtReframingWorksheet />
      </section>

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
