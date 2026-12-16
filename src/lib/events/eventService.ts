import { getPublicServerClient, getSupabaseClient } from '../supabase/client';
import type { Database, Json } from '../supabase/database.types';
import { compressImageToWebp } from '../media/webpCompress';
import type { EventDossier, RegistrationPayload } from './dossier';

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type EventRow = Database['public']['Tables']['events']['Row'];
export type RegistrationRow = Database['public']['Tables']['registrations']['Row'];
export type AuditLogRow = Database['public']['Tables']['audit_log']['Row'];

export interface EventSeatCount {
  event_id: string;
  confirmed_count: number;
  waitlisted_count: number;
}

export interface LinkedWorkflowSummary {
  id: string;
  slug: string;
  title: string;
  summary: string;
  stepsCount: number;
  tasksCount: number;
}

export interface AdminEventInput {
  id?: string;
  slug: string;
  title: string;
  summary: string;
  body_md: string;
  cover_image_url: string | null;
  venue: string;
  starts_at: string;
  ends_at: string | null;
  registration_deadline: string | null;
  capacity: number;
  status: Database['public']['Enums']['event_status'];
  previous_event_id?: string | null;
  event_type?: string;
  category_track?: string;
  registration_mode?: 'individual' | 'team' | 'external' | 'closed';
  external_registration_url?: string | null;
  external_platform_name?: string;
  waitlist_enabled?: boolean;
  participation_mode?: 'solo' | 'team' | 'hybrid';
  difficulty_level?: 'beginner' | 'intermediate' | 'advanced' | 'all_levels';
  team_min_size?: number;
  team_max_size?: number;
  track_options?: string[];
  dossier?: EventDossier;
}

export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
}

export function isProfileComplete(
  prof: { name?: string | null; institution?: string | null; year?: string | null } | null | undefined,
): boolean {
  return Boolean(prof?.name?.trim() && prof?.institution?.trim() && prof?.year?.trim());
}

export async function getMyProfile(): Promise<ProfileRow | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', session.user.id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

export async function updateMyProfile(patch: {
  name?: string;
  institution: string;
  year: string;
}): Promise<ProfileRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client unavailable.');

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) throw new Error('Please sign in first.');

  const cleanInstitution = patch.institution.trim();
  const cleanYear = patch.year.trim();
  const cleanName = typeof patch.name === 'string' ? patch.name.trim() : undefined;
  if ((cleanName !== undefined && !cleanName) || !cleanInstitution || !cleanYear) {
    throw new Error('Please fill in your full name, institution, and joining batch / year.');
  }

  const updatePayload: { name?: string; institution: string; year: string } = {
    institution: cleanInstitution,
    year: cleanYear,
  };
  if (cleanName !== undefined) {
    updatePayload.name = cleanName;
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(updatePayload)
    .eq('id', session.user.id)
    .select()
    .single();

  if (error) throw new Error(error.message);
  window.dispatchEvent(new CustomEvent('etc:auth-changed', { detail: { session } }));
  return data;
}

const EVENTS_CACHE_KEY = 'etc_public_events_v1';

export function readCachedPublicEvents(): {
  events: EventRow[];
  counts: Record<string, EventSeatCount>;
  workflowsByEvent: Record<string, LinkedWorkflowSummary>;
} | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(EVENTS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      events?: EventRow[];
      counts?: Record<string, EventSeatCount>;
      workflowsByEvent?: Record<string, LinkedWorkflowSummary>;
    };
    if (!Array.isArray(parsed.events)) return null;
    return {
      events: parsed.events,
      counts: parsed.counts ?? {},
      workflowsByEvent: parsed.workflowsByEvent ?? {},
    };
  } catch {
    return null;
  }
}

function buildWorkflowEventMap(
  workflows: Array<{ id: string; event_id: string | null; slug: string; title: string; summary: string }>,
  steps: Array<{ workflow_id: string }>,
  tasks: Array<{ workflow_id: string }>,
): Record<string, LinkedWorkflowSummary> {
  const stepCounts = new Map<string, number>();
  for (const s of steps) {
    stepCounts.set(s.workflow_id, (stepCounts.get(s.workflow_id) ?? 0) + 1);
  }
  const taskCounts = new Map<string, number>();
  for (const t of tasks) {
    taskCounts.set(t.workflow_id, (taskCounts.get(t.workflow_id) ?? 0) + 1);
  }

  const out: Record<string, LinkedWorkflowSummary> = {};
  for (const wf of workflows) {
    if (!wf.event_id) continue;
    out[wf.event_id] = {
      id: wf.id,
      slug: wf.slug,
      title: wf.title,
      summary: wf.summary,
      stepsCount: stepCounts.get(wf.id) ?? 0,
      tasksCount: taskCounts.get(wf.id) ?? 0,
    };
  }
  return out;
}

export async function listPublicEventsServer(): Promise<{
  events: EventRow[];
  counts: Record<string, EventSeatCount>;
  workflowsByEvent: Record<string, LinkedWorkflowSummary>;
}> {
  const supabase = getPublicServerClient();
  if (!supabase) return { events: [], counts: {}, workflowsByEvent: {} };
  try {
    const [{ data: events }, { data: countsRaw }, { data: workflows }, { data: steps }, { data: tasks }] =
      await Promise.all([
        supabase
          .from('events')
          .select('*')
          .eq('status', 'published')
          .order('starts_at', { ascending: true }),
        supabase.rpc('get_event_counts'),
        supabase
          .from('workflows')
          .select('id, event_id, slug, title, summary')
          .eq('status', 'published'),
        supabase.from('steps').select('workflow_id'),
        supabase.from('tasks').select('workflow_id'),
      ]);

    const counts: Record<string, EventSeatCount> = {};
    for (const row of countsRaw ?? []) {
      counts[row.event_id] = {
        event_id: row.event_id,
        confirmed_count: Number(row.confirmed_count ?? 0),
        waitlisted_count: Number(row.waitlisted_count ?? 0),
      };
    }
    return {
      events: events ?? [],
      counts,
      workflowsByEvent: buildWorkflowEventMap(workflows ?? [], steps ?? [], tasks ?? []),
    };
  } catch {
    return { events: [], counts: {}, workflowsByEvent: {} };
  }
}

export async function listPublicEvents(): Promise<{
  events: EventRow[];
  counts: Record<string, EventSeatCount>;
  workflowsByEvent: Record<string, LinkedWorkflowSummary>;
  myRegistrations: Record<string, RegistrationRow>;
  signedIn: boolean;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { events: [], counts: {}, workflowsByEvent: {}, myRegistrations: {}, signedIn: false };
  }

  const [
    { data: events, error: eventsError },
    { data: countsRaw, error: countsError },
    { data: workflows },
    { data: steps },
    { data: tasks },
    { data: sessionData },
  ] = await Promise.all([
    supabase
      .from('events')
      .select('*')
      .eq('status', 'published')
      .order('starts_at', { ascending: true }),
    supabase.rpc('get_event_counts'),
    supabase
      .from('workflows')
      .select('id, event_id, slug, title, summary')
      .eq('status', 'published'),
    supabase.from('steps').select('workflow_id'),
    supabase.from('tasks').select('workflow_id'),
    supabase.auth.getSession(),
  ]);

  if (eventsError) throw new Error(eventsError.message);
  if (countsError) throw new Error(countsError.message);

  const counts: Record<string, EventSeatCount> = {};
  for (const row of countsRaw ?? []) {
    counts[row.event_id] = {
      event_id: row.event_id,
      confirmed_count: Number(row.confirmed_count ?? 0),
      waitlisted_count: Number(row.waitlisted_count ?? 0),
    };
  }

  const workflowsByEvent = buildWorkflowEventMap(workflows ?? [], steps ?? [], tasks ?? []);

  const signedIn = Boolean(sessionData.session?.user);
  const myRegistrations: Record<string, RegistrationRow> = {};
  if (sessionData.session?.user) {
    const { data: regs } = await supabase
      .from('registrations')
      .select('*')
      .eq('user_id', sessionData.session.user.id);
    for (const reg of regs ?? []) {
      myRegistrations[reg.event_id] = reg;
    }
  }

  try {
    localStorage.setItem(
      EVENTS_CACHE_KEY,
      JSON.stringify({ events: events ?? [], counts, workflowsByEvent }),
    );
  } catch {
    // ignore storage quota errors
  }

  return { events: events ?? [], counts, workflowsByEvent, myRegistrations, signedIn };
}

export async function registerForEvent(
  eventId: string,
  note = '',
  payload?: RegistrationPayload,
): Promise<RegistrationRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client unavailable.');

  const { data, error } = await supabase.rpc('register_for_event', {
    p_event_id: eventId,
    p_note: note,
    p_payload: (payload ?? {}) as unknown as Json,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function cancelEventRegistration(eventId: string): Promise<RegistrationRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client unavailable.');

  const { data, error } = await supabase.rpc('cancel_registration', {
    p_event_id: eventId,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function listMyRegistrations(): Promise<
  Array<RegistrationRow & { event: EventRow | null }>
> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) return [];

  const { data, error } = await supabase
    .from('registrations')
    .select('*, events(*)')
    .eq('user_id', session.user.id)
    .neq('status', 'cancelled')
    .order('registered_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    ...row,
    event: (row as unknown as { events?: EventRow | null }).events ?? null,
  }));
}

export async function listAdminEvents(): Promise<{
  events: EventRow[];
  counts: Record<string, EventSeatCount>;
  auditLogs: AuditLogRow[];
}> {
  const supabase = getSupabaseClient();
  if (!supabase) return { events: [], counts: {}, auditLogs: [] };

  const [{ data: events, error: eventsErr }, { data: countsRaw }, { data: logs }] =
    await Promise.all([
      supabase.from('events').select('*').order('starts_at', { ascending: false }),
      supabase.rpc('get_event_counts'),
      supabase.from('audit_log').select('*').order('created_at', { ascending: false }).limit(25),
    ]);

  if (eventsErr) throw new Error(eventsErr.message);

  const counts: Record<string, EventSeatCount> = {};
  for (const row of countsRaw ?? []) {
    counts[row.event_id] = {
      event_id: row.event_id,
      confirmed_count: Number(row.confirmed_count ?? 0),
      waitlisted_count: Number(row.waitlisted_count ?? 0),
    };
  }

  return {
    events: events ?? [],
    counts,
    auditLogs: logs ?? [],
  };
}

export async function saveAdminEvent(input: AdminEventInput): Promise<EventRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client unavailable.');

  const payload = {
    slug: input.slug.trim(),
    title: input.title.trim(),
    summary: input.summary.trim(),
    body_md: input.body_md,
    cover_image_url: input.cover_image_url || null,
    venue: input.venue.trim(),
    starts_at: input.starts_at,
    ends_at: input.ends_at || null,
    registration_deadline: input.registration_deadline || null,
    capacity: input.capacity,
    status: input.status,
    previous_event_id: input.previous_event_id || null,
    event_type: input.event_type?.trim() || 'hands_on_workshop',
    category_track: input.category_track?.trim() || 'General Technology',
    registration_mode: input.registration_mode ?? 'individual',
    external_registration_url: input.external_registration_url?.trim() || null,
    external_platform_name: input.external_platform_name?.trim() || '',
    waitlist_enabled: input.waitlist_enabled ?? true,
    participation_mode: input.participation_mode ?? 'solo',
    difficulty_level: input.difficulty_level ?? 'intermediate',
    team_min_size: Math.max(1, input.team_min_size ?? 1),
    team_max_size: Math.max(Math.max(1, input.team_min_size ?? 1), input.team_max_size ?? 4),
    track_options: (input.track_options ?? []) as unknown as NonNullable<Json>,
    dossier: (input.dossier ?? {}) as unknown as NonNullable<Json>,
    published_at: input.status === 'published' ? new Date().toISOString() : null,
  };

  if (input.id) {
    const { data, error } = await supabase
      .from('events')
      .update(payload)
      .eq('id', input.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  const { data, error } = await supabase.from('events').insert(payload).select().single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteAdminEvent(eventId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client unavailable.');

  const { error } = await supabase.from('events').delete().eq('id', eventId);
  if (error) throw new Error(error.message);
}

export async function uploadEventBanner(
  file: File,
  altText = '',
  folder: 'events' | 'events/speakers' | 'events/gallery' = 'events',
): Promise<string> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client unavailable.');

  const compressed = await compressImageToWebp(file, {
    maxWidth: folder === 'events/speakers' ? 640 : 1600,
    quality: folder === 'events/speakers' ? 0.84 : 0.88,
  });
  const safeBase = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 40) || 'banner';
  const bucketPath = `${folder}/${Date.now()}-${safeBase}.webp`;

  const { error: uploadErr } = await supabase.storage
    .from('public-media')
    .upload(bucketPath, compressed.blob, {
      contentType: 'image/webp',
      cacheControl: '31536000',
      upsert: false,
    });

  if (uploadErr) throw new Error(uploadErr.message);

  const {
    data: { publicUrl },
  } = supabase.storage.from('public-media').getPublicUrl(bucketPath);

  await supabase.from('media_assets').insert({
    bucket_path: bucketPath,
    public_url: publicUrl,
    alt_text: altText.trim() || safeBase,
    width: compressed.width,
    height: compressed.height,
    bytes: compressed.bytes,
    mime_type: compressed.mimeType,
  });

  return publicUrl;
}
