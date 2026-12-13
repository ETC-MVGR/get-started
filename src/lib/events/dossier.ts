import type { Json } from '../supabase/database.types';

export const EVENT_TYPES = [
  { value: 'hands_on_workshop', label: 'Hands-on Technical Workshop' },
  { value: 'ai_ml_genai', label: 'AI/ML & Generative AI Session' },
  { value: 'agentic_ai_mcp', label: 'Agentic AI, AI Skills & MCP Workshop' },
  { value: 'web_fullstack', label: 'Web & Full-Stack Engineering' },
  { value: 'data_cloud', label: 'Data Engineering & Cloud' },
  { value: '3d_spatial', label: '3D Web, Graphics & Spatial Computing' },
  { value: 'hackathon', label: 'Hackathon & Technical Challenge' },
  { value: 'bootcamp', label: 'Bootcamp & Skill Program' },
  { value: 'guest_speaker', label: 'Industry Expert / Guest Session' },
  { value: 'competition', label: 'Technical Competition' },
] as const;

export type EventTypeValue = (typeof EVENT_TYPES)[number]['value'];

export const CATEGORY_TRACKS = [
  'AI & Generative AI',
  'Agentic AI & Automation',
  'Web & App Development',
  'Data Engineering',
  'Cloud & DevOps',
  '3D Graphics & Spatial Computing',
  'Cybersecurity',
  'Hardware & Emerging Technologies',
  'General Technology',
] as const;

export type CategoryTrack = (typeof CATEGORY_TRACKS)[number];

export const REGISTRATION_MODES = [
  { value: 'individual', label: 'Individual Registration' },
  { value: 'team', label: 'Team Registration' },
  { value: 'external', label: 'External Platform Redirect' },
  { value: 'closed', label: 'Closed Registration' },
] as const;

export type RegistrationMode = (typeof REGISTRATION_MODES)[number]['value'];

export const PARTICIPATION_MODES = [
  { value: 'solo', label: 'Solo' },
  { value: 'team', label: 'Team' },
  { value: 'hybrid', label: 'Solo or Team' },
] as const;

export type ParticipationMode = (typeof PARTICIPATION_MODES)[number]['value'];

export const DIFFICULTY_LEVELS = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
  { value: 'all_levels', label: 'All levels' },
] as const;

export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number]['value'];

export interface EventModuleTopic {
  title: string;
  description?: string;
  tools?: string[];
}

export interface EventPrerequisiteItem {
  label: string;
  level: 'mandatory' | 'recommended';
  detail?: string;
}

export interface EventSpeaker {
  name: string;
  role: string;
  organization?: string;
  avatar_url?: string;
}

export interface EventMediaItem {
  url: string;
  caption?: string;
}

export interface EventDossier {
  duration?: string;
  topics?: EventModuleTopic[];
  prerequisites?: {
    knowledge?: EventPrerequisiteItem[];
    software_accounts?: EventPrerequisiteItem[];
    hardware?: string;
  };
  speakers?: EventSpeaker[];
  outcomes?: {
    skills?: string[];
    technologies?: string[];
    hands_on_implementation?: boolean;
    hands_on_note?: string;
  };
  highlights?: {
    certificate_eligible?: boolean;
    resources_included?: boolean;
    post_event_resources?: string[];
  };
  registration_config?: {
    special_instructions?: string;
  };
  archive?: {
    attendance_highlight?: string;
    outcomes_achievements?: string[];
    media_gallery?: EventMediaItem[];
  };
}

export interface TeamMemberInput {
  name: string;
  email: string;
  role?: string;
}

export interface RegistrationPayload {
  mode: 'individual' | 'team';
  team_name?: string;
  team_size?: number;
  leader_name?: string;
  leader_email?: string;
  leader_phone?: string;
  members?: TeamMemberInput[];
  track_preference?: string;
  hardware_confirmed?: boolean;
}

export function getEventTypeLabel(value: string | null | undefined): string {
  const match = EVENT_TYPES.find((item) => item.value === value);
  return match ? match.label : 'Technical Session';
}

export function getDifficultyLabel(value: string | null | undefined): string {
  const match = DIFFICULTY_LEVELS.find((item) => item.value === value);
  return match ? match.label : 'Intermediate';
}

export function getParticipationLabel(value: string | null | undefined): string {
  const match = PARTICIPATION_MODES.find((item) => item.value === value);
  return match ? match.label : 'Solo';
}

export function parseTrackOptions(raw: Json | unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean);
}

export function parseEventDossier(raw: Json | unknown): EventDossier {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;

  const topics: EventModuleTopic[] = [];
  if (Array.isArray(obj.topics)) {
    for (const item of obj.topics) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const title = asString(rec.title);
      if (!title) continue;
      const description = asString(rec.description);
      const tools = asStringArray(rec.tools);
      topics.push({
        title,
        ...(description ? { description } : {}),
        ...(tools.length > 0 ? { tools } : {}),
      });
    }
  }

  const parsePrereqList = (list: unknown): EventPrerequisiteItem[] => {
    if (!Array.isArray(list)) return [];
    const out: EventPrerequisiteItem[] = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const label = asString(rec.label);
      if (!label) continue;
      const level = rec.level === 'recommended' ? 'recommended' : 'mandatory';
      const detail = asString(rec.detail);
      out.push({ label, level, ...(detail ? { detail } : {}) });
    }
    return out;
  };

  const rawPrereq =
    obj.prerequisites && typeof obj.prerequisites === 'object' && !Array.isArray(obj.prerequisites)
      ? (obj.prerequisites as Record<string, unknown>)
      : {};
  const knowledge = parsePrereqList(rawPrereq.knowledge);
  const softwareAccounts = parsePrereqList(rawPrereq.software_accounts);
  const hardware = asString(rawPrereq.hardware);

  const speakers: EventSpeaker[] = [];
  if (Array.isArray(obj.speakers)) {
    for (const item of obj.speakers) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const name = asString(rec.name);
      const role = asString(rec.role);
      if (!name) continue;
      const organization = asString(rec.organization);
      const avatar_url = asString(rec.avatar_url);
      speakers.push({
        name,
        role: role || 'Mentor',
        ...(organization ? { organization } : {}),
        ...(avatar_url ? { avatar_url } : {}),
      });
    }
  }

  const rawOutcomes =
    obj.outcomes && typeof obj.outcomes === 'object' && !Array.isArray(obj.outcomes)
      ? (obj.outcomes as Record<string, unknown>)
      : {};
  const skills = asStringArray(rawOutcomes.skills);
  const technologies = asStringArray(rawOutcomes.technologies);
  const handsOn =
    typeof rawOutcomes.hands_on_implementation === 'boolean'
      ? rawOutcomes.hands_on_implementation
      : undefined;
  const handsOnNote = asString(rawOutcomes.hands_on_note);

  const rawHighlights =
    obj.highlights && typeof obj.highlights === 'object' && !Array.isArray(obj.highlights)
      ? (obj.highlights as Record<string, unknown>)
      : {};
  const certificateEligible =
    typeof rawHighlights.certificate_eligible === 'boolean'
      ? rawHighlights.certificate_eligible
      : undefined;
  const resourcesIncluded =
    typeof rawHighlights.resources_included === 'boolean'
      ? rawHighlights.resources_included
      : undefined;
  const postEventResources = asStringArray(rawHighlights.post_event_resources);

  const rawRegConfig =
    obj.registration_config &&
    typeof obj.registration_config === 'object' &&
    !Array.isArray(obj.registration_config)
      ? (obj.registration_config as Record<string, unknown>)
      : {};
  const specialInstructions = asString(rawRegConfig.special_instructions);

  const rawArchive =
    obj.archive && typeof obj.archive === 'object' && !Array.isArray(obj.archive)
      ? (obj.archive as Record<string, unknown>)
      : {};
  const attendanceHighlight = asString(rawArchive.attendance_highlight);
  const outcomesAchievements = asStringArray(rawArchive.outcomes_achievements);
  const mediaGallery: EventMediaItem[] = [];
  if (Array.isArray(rawArchive.media_gallery)) {
    for (const item of rawArchive.media_gallery) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const url = asString(rec.url);
      if (!url) continue;
      const caption = asString(rec.caption);
      mediaGallery.push({ url, ...(caption ? { caption } : {}) });
    }
  }

  const duration = asString(obj.duration);

  const out: EventDossier = {};
  if (duration) out.duration = duration;
  if (topics.length > 0) out.topics = topics;
  if (knowledge.length > 0 || softwareAccounts.length > 0 || hardware) {
    out.prerequisites = {
      ...(knowledge.length > 0 ? { knowledge } : {}),
      ...(softwareAccounts.length > 0 ? { software_accounts: softwareAccounts } : {}),
      ...(hardware ? { hardware } : {}),
    };
  }
  if (speakers.length > 0) out.speakers = speakers;
  if (
    skills.length > 0 ||
    technologies.length > 0 ||
    handsOn !== undefined ||
    handsOnNote
  ) {
    out.outcomes = {
      ...(skills.length > 0 ? { skills } : {}),
      ...(technologies.length > 0 ? { technologies } : {}),
      ...(handsOn !== undefined ? { hands_on_implementation: handsOn } : {}),
      ...(handsOnNote ? { hands_on_note: handsOnNote } : {}),
    };
  }
  if (
    certificateEligible !== undefined ||
    resourcesIncluded !== undefined ||
    postEventResources.length > 0
  ) {
    out.highlights = {
      ...(certificateEligible !== undefined ? { certificate_eligible: certificateEligible } : {}),
      ...(resourcesIncluded !== undefined ? { resources_included: resourcesIncluded } : {}),
      ...(postEventResources.length > 0 ? { post_event_resources: postEventResources } : {}),
    };
  }
  if (specialInstructions) {
    out.registration_config = { special_instructions: specialInstructions };
  }
  if (attendanceHighlight || outcomesAchievements.length > 0 || mediaGallery.length > 0) {
    out.archive = {
      ...(attendanceHighlight ? { attendance_highlight: attendanceHighlight } : {}),
      ...(outcomesAchievements.length > 0 ? { outcomes_achievements: outcomesAchievements } : {}),
      ...(mediaGallery.length > 0 ? { media_gallery: mediaGallery } : {}),
    };
  }

  return out;
}

export function hasStructuredWhatsCovered(dossier: EventDossier): boolean {
  return Boolean(
    (dossier.topics && dossier.topics.length > 0) ||
      dossier.prerequisites ||
      (dossier.speakers && dossier.speakers.length > 0) ||
      dossier.outcomes ||
      dossier.highlights,
  );
}

export function createEmptyDossier(): EventDossier {
  return {
    duration: '',
    topics: [],
    prerequisites: {
      knowledge: [],
      software_accounts: [],
      hardware: '',
    },
    speakers: [],
    outcomes: {
      skills: [],
      technologies: [],
      hands_on_implementation: true,
      hands_on_note: '',
    },
    highlights: {
      certificate_eligible: false,
      resources_included: true,
      post_event_resources: [],
    },
    registration_config: {
      special_instructions: '',
    },
    archive: {
      attendance_highlight: '',
      outcomes_achievements: [],
      media_gallery: [],
    },
  };
}
