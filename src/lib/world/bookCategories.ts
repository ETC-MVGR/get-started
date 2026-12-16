import type { WorkflowBundle } from '../workflows/teachingService';

export type BookCategoryId =
  | 'data-cloud'
  | 'web-app'
  | 'spatial-systems'
  | 'ai-agents'
  | 'all';

export interface BookCategoryDefinition {
  id: BookCategoryId;
  title: string;
  subtitle: string;
  coverColor: string;
  accentColor: string;
  spineLabel: string;
  tracks: string[];
}

export interface BookVolumeData extends BookCategoryDefinition {
  workflows: WorkflowBundle[];
}

export const BOOK_CATEGORY_DEFINITIONS: readonly BookCategoryDefinition[] = [
  {
    id: 'data-cloud',
    title: 'Data & Cloud',
    subtitle: 'Pipelines, Postgres, Cloud & DevOps guides',
    coverColor: '#6e4730',
    accentColor: '#e8d9c5',
    spineLabel: 'DATA & CLOUD',
    tracks: ['Data Engineering', 'Cloud & DevOps'],
  },
  {
    id: 'web-app',
    title: 'Web & App',
    subtitle: 'Frontend craft, full-stack frameworks & UI systems',
    coverColor: '#5f7d95',
    accentColor: '#eef3f7',
    spineLabel: 'WEB & APP',
    tracks: ['Web & App Development'],
  },
  {
    id: 'spatial-systems',
    title: '3D & Emerging Tech',
    subtitle: 'Graphics, shaders, security & hardware labs',
    coverColor: '#c46d53',
    accentColor: '#fdf2ee',
    spineLabel: '3D & HARDWARE',
    tracks: [
      '3D Graphics & Spatial Computing',
      'Cybersecurity',
      'Hardware & Emerging Technologies',
      'General Technology',
    ],
  },
  {
    id: 'ai-agents',
    title: 'AI & Agents',
    subtitle: 'LLMs, agentic workflows, prompts & MCP tracks',
    coverColor: '#5a7260',
    accentColor: '#eff5f0',
    spineLabel: 'AI & AGENTS',
    tracks: ['AI & Generative AI', 'Agentic AI & Automation'],
  },
  {
    id: 'all',
    title: 'All Categories',
    subtitle: 'Complete compendium of every published workshop workflow',
    coverColor: '#d9a441',
    accentColor: '#fff9ec',
    spineLabel: 'ALL CATEGORIES',
    tracks: [],
  },
] as const;

export function resolveBookCategoryId(
  bundle: WorkflowBundle,
  eventsById: Record<string, { category_track?: string | null } | undefined> = {},
): Exclude<BookCategoryId, 'all'> {
  const linkedEventId = bundle.workflow.event_id ?? bundle.event?.id ?? null;
  const track = linkedEventId ? eventsById[linkedEventId]?.category_track : null;

  if (track) {
    for (const def of BOOK_CATEGORY_DEFINITIONS) {
      if (def.id === 'all') continue;
      if (def.tracks.includes(track)) {
        return def.id;
      }
    }
  }

  const text = `${bundle.workflow.title} ${bundle.workflow.summary ?? ''}`;
  if (/\b(agent|mcp|llm|ai|ml|genai|prompt|rag)\b/i.test(text)) {
    return 'ai-agents';
  }
  if (/\b(web|astro|react|svelte|css|frontend|fullstack|app|ui|html)\b/i.test(text)) {
    return 'web-app';
  }
  if (/\b(data|sql|postgres|supabase|cloud|devops|docker|pipeline|etl)\b/i.test(text)) {
    return 'data-cloud';
  }
  return 'spatial-systems';
}

export function groupWorkflowsIntoBooks(
  bundles: WorkflowBundle[],
  eventsById: Record<string, { category_track?: string | null } | undefined> = {},
): BookVolumeData[] {
  const buckets = new Map<Exclude<BookCategoryId, 'all'>, WorkflowBundle[]>();
  for (const def of BOOK_CATEGORY_DEFINITIONS) {
    if (def.id !== 'all') buckets.set(def.id, []);
  }

  for (const bundle of bundles) {
    const targetId = resolveBookCategoryId(bundle, eventsById);
    buckets.get(targetId)?.push(bundle);
  }

  return BOOK_CATEGORY_DEFINITIONS.map((def) => ({
    ...def,
    workflows: def.id === 'all' ? [...bundles] : (buckets.get(def.id) ?? []),
  }));
}
