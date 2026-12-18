/**
 * Relationship Boundaries, Care Plan Network, and Interaction Tracker State
 */
import { create } from 'zustand';
import { getStorage, setStorage } from '@/lib/storage';

export interface BoundaryRule {
  id: string;
  title: string;
  category: 'communication' | 'time' | 'energy' | 'emotional';
  rule: string;
  active: boolean;
  createdAt: string;
}

export interface BoundaryTemplate {
  id: string;
  title: string;
  category: BoundaryRule['category'];
  rule: string;
}

export interface NetworkContact {
  id: string;
  firstName: string;
  lastName: string;
  role: 'ally' | 'accountability' | 'professional' | 'trusted';
  relationship: string;
  relationshipOther?: string;
  contactInfo?: string;
  boundaryNotes?: string;
  activeInCarePlan: boolean;
  /** Boundary rule IDs the user wants to keep in mind when interacting with this person. */
  appliedBoundaryIds: string[];
  createdAt: string;
}

export interface InteractionRecord {
  id: string;
  contactId?: string;
  occurredAt: string;
  emotionBefore: string;
  emotionAfter: string;
  durationMinutes: number;
  incidentDescription: string;
  createdAt: string;
}

interface RelationshipState {
  boundaries: BoundaryRule[];
  contacts: NetworkContact[];
  interactions: InteractionRecord[];
  isHydrated: boolean;

  hydrate: () => void;
  addBoundary: (boundary: Omit<BoundaryRule, 'id' | 'createdAt'>) => void;
  updateBoundary: (id: string, updates: Partial<BoundaryRule>) => void;
  deleteBoundary: (id: string) => void;

  addContact: (contact: Omit<NetworkContact, 'id' | 'createdAt'>) => void;
  updateContact: (id: string, updates: Partial<NetworkContact>) => void;
  deleteContact: (id: string) => void;

  addInteraction: (interaction: Omit<InteractionRecord, 'id' | 'createdAt'>) => void;
  updateInteraction: (id: string, updates: Partial<InteractionRecord>) => void;
  deleteInteraction: (id: string) => void;
}

export const BOUNDARIES_KEY = 'rehardwire_boundaries_v1';
export const CONTACTS_KEY = 'rehardwire_care_network_v1';
export const INTERACTIONS_KEY = 'rehardwire_interactions_v1';

export const BOUNDARY_TEMPLATES: BoundaryTemplate[] = [
  {
    id: 'tpl-time-1',
    title: 'Evening Response Cutoff',
    category: 'time',
    rule: 'I will not start or continue heavy problem-solving conversations after 8 PM so I can rest.',
  },
  {
    id: 'tpl-communication-1',
    title: 'Pause Before Replying to Hard Messages',
    category: 'communication',
    rule: 'When I receive an upsetting message, I will wait at least one hour before replying so I can respond from a calmer place.',
  },
  {
    id: 'tpl-emotional-1',
    title: 'Emotional Capacity Check-In',
    category: 'emotional',
    rule: "Before taking on someone else's crisis, I will check my own battery level and set a 15-minute timer if I need to step back.",
  },
  {
    id: 'tpl-communication-2',
    title: 'Say No Without Over-Explaining',
    category: 'communication',
    rule: "I can decline a request with a simple 'I can't take that on right now' and do not owe a long justification.",
  },
  {
    id: 'tpl-time-2',
    title: 'Protect My Focus Blocks',
    category: 'time',
    rule: 'During my scheduled focus time, I will silence non-urgent messages and return them during my next break.',
  },
  {
    id: 'tpl-energy-1',
    title: 'Energy-Saving Social Limit',
    category: 'energy',
    rule: 'I will limit high-energy social visits to one per weekend and schedule quiet recovery time afterward.',
  },
  {
    id: 'tpl-emotional-2',
    title: 'Keep Personal Details Private Until Trusted',
    category: 'emotional',
    rule: 'I will share personal or sensitive details only after I feel safe and trust has been established.',
  },
  {
    id: 'tpl-time-3',
    title: 'No Problem-Solving Before Coffee',
    category: 'time',
    rule: 'I will not engage in serious discussions or planning before 9 AM on weekdays.',
  },
  {
    id: 'tpl-communication-3',
    title: 'Step Back When Voices Get Loud',
    category: 'communication',
    rule: 'If voices are raised in a conversation, I will pause and suggest we continue when we can both speak calmly.',
  },
  {
    id: 'tpl-energy-2',
    title: 'Reserve Sundays for Rest',
    category: 'energy',
    rule: 'I will keep Sundays free of commitments and use the day to recharge for the week ahead.',
  },
];

const DEFAULT_BOUNDARIES: BoundaryRule[] = [
  {
    id: 'b1',
    title: 'Space After High-Stress Hours',
    category: 'time',
    rule: 'I will not engage in heavy problem-solving or administrative discussions after 8 PM.',
    active: true,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'b2',
    title: 'Emotional Capacity Check',
    category: 'emotional',
    rule: 'Before taking on others crises, I will check my current battery level and set a 15-minute timer if needed.',
    active: true,
    createdAt: new Date().toISOString(),
  },
];

const DEFAULT_CONTACTS: NetworkContact[] = [
  {
    id: 'c1',
    firstName: 'Alex',
    lastName: 'Rivera',
    role: 'ally',
    relationship: 'Friend',
    contactInfo: 'Trusted friend / partner',
    boundaryNotes: 'Can be reached for grounding check-ins anytime.',
    activeInCarePlan: true,
    appliedBoundaryIds: [],
    createdAt: new Date().toISOString(),
  },
];

export const EMOTION_OPTIONS = [
  'Calm', 'Hopeful', 'Neutral', 'Anxious', 'Overwhelmed', 'Drained',
  'Angry', 'Sad', 'Grateful', 'Numb', 'Energized', 'Other',
];

export const DURATION_PRESETS = [
  { label: 'Under 15 min', minutes: 10 },
  { label: '15–30 min', minutes: 22 },
  { label: '30–60 min', minutes: 45 },
  { label: '1–2 hours', minutes: 90 },
  { label: '2+ hours', minutes: 150 },
];

export function contactFullName(contact: Pick<NetworkContact, 'firstName' | 'lastName'>): string {
  return `${contact.firstName} ${contact.lastName}`.trim();
}

export function getInteractionsForContact(interactions: InteractionRecord[], contactId: string): InteractionRecord[] {
  return interactions
    .filter((i) => i.contactId === contactId)
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
}

export const useRelationshipStore = create<RelationshipState>((set, get) => ({
  boundaries: [],
  contacts: [],
  interactions: [],
  isHydrated: false,

  hydrate: () => {
    if (get().isHydrated) return;
    const boundaries = getStorage<BoundaryRule[]>(BOUNDARIES_KEY) ?? DEFAULT_BOUNDARIES;
    const storedContacts = getStorage<NetworkContact[]>(CONTACTS_KEY);
    const interactions = getStorage<InteractionRecord[]>(INTERACTIONS_KEY) ?? [];

    let contacts: NetworkContact[];
    if (storedContacts) {
      contacts = storedContacts.map((c) => {
        const legacy = c as NetworkContact & { name?: string };
        // Migrate legacy records that stored a single `name` field.
        if (!c.firstName && !c.lastName && legacy.name) {
          const [first, ...rest] = String(legacy.name).split(/\\s+/);
          return {
            ...c,
            firstName: first ?? '',
            lastName: rest.join(' ') ?? '',
            relationship: c.relationship ?? '',
            appliedBoundaryIds: c.appliedBoundaryIds ?? [],
          };
        }
        return {
          ...c,
          firstName: c.firstName ?? '',
          lastName: c.lastName ?? '',
          relationship: c.relationship ?? '',
          relationshipOther: c.relationshipOther,
          appliedBoundaryIds: c.appliedBoundaryIds ?? [],
        };
      });
    } else {
      contacts = DEFAULT_CONTACTS;
      setStorage(CONTACTS_KEY, DEFAULT_CONTACTS);
    }

    if (!getStorage<BoundaryRule[]>(BOUNDARIES_KEY)) setStorage(BOUNDARIES_KEY, boundaries);
    setStorage(INTERACTIONS_KEY, interactions);
    set({ boundaries, contacts, interactions, isHydrated: true });
  },

  addBoundary: (boundaryData) => {
    const newBoundary: BoundaryRule = {
      id: `bound_${Date.now().toString(36)}`,
      ...boundaryData,
      createdAt: new Date().toISOString(),
    };
    const boundaries = [newBoundary, ...get().boundaries];
    setStorage(BOUNDARIES_KEY, boundaries);
    set({ boundaries });
  },

  updateBoundary: (id, updates) => {
    const boundaries = get().boundaries.map((b) => (b.id === id ? { ...b, ...updates } : b));
    setStorage(BOUNDARIES_KEY, boundaries);
    set({ boundaries });
  },

  deleteBoundary: (id) => {
    const boundaries = get().boundaries.filter((b) => b.id !== id);
    setStorage(BOUNDARIES_KEY, boundaries);
    set({ boundaries });
  },

  addContact: (contactData) => {
    const newContact: NetworkContact = {
      id: `contact_${Date.now().toString(36)}`,
      ...contactData,
      appliedBoundaryIds: contactData.appliedBoundaryIds ?? [],
      createdAt: new Date().toISOString(),
    };
    const contacts = [newContact, ...get().contacts];
    setStorage(CONTACTS_KEY, contacts);
    set({ contacts });
  },

  updateContact: (id, updates) => {
    const contacts = get().contacts.map((c) => (c.id === id ? { ...c, ...updates } : c));
    setStorage(CONTACTS_KEY, contacts);
    set({ contacts });
  },

  deleteContact: (id) => {
    const contacts = get().contacts.filter((c) => c.id !== id);
    setStorage(CONTACTS_KEY, contacts);
    set({ contacts });
  },

  addInteraction: (interactionData) => {
    const newInteraction: InteractionRecord = {
      id: `interaction_${Date.now().toString(36)}`,
      ...interactionData,
      createdAt: new Date().toISOString(),
    };
    const interactions = [newInteraction, ...get().interactions];
    setStorage(INTERACTIONS_KEY, interactions);
    set({ interactions });
  },

  updateInteraction: (id, updates) => {
    const interactions = get().interactions.map((i) => (i.id === id ? { ...i, ...updates } : i));
    setStorage(INTERACTIONS_KEY, interactions);
    set({ interactions });
  },

  deleteInteraction: (id) => {
    const interactions = get().interactions.filter((i) => i.id !== id);
    setStorage(INTERACTIONS_KEY, interactions);
    set({ interactions });
  },
}));
