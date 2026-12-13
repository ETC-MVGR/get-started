import { getPublicServerClient, getSupabaseClient } from '../supabase/client';
import type { Database } from '../supabase/database.types';
import { compressImageToWebp } from '../media/webpCompress';

export type WorkflowRow = Database['public']['Tables']['workflows']['Row'];
export type StepRow = Database['public']['Tables']['steps']['Row'];
export type ProgressRow = Database['public']['Tables']['progress']['Row'];
export type TaskRow = Database['public']['Tables']['tasks']['Row'];
export type SubmissionRow = Database['public']['Tables']['submissions']['Row'];
export type ReviewRow = Database['public']['Tables']['reviews']['Row'];
export type TaskType = Database['public']['Enums']['task_type'];
export type SubmissionStatus = Database['public']['Enums']['submission_status'];

export interface WorkflowEventMeta {
  id: string;
  slug: string;
  title: string;
  starts_at: string;
  ends_at: string | null;
  previous_event_id: string | null;
}

export interface WorkflowBundle {
  workflow: WorkflowRow;
  event: WorkflowEventMeta | null;
  steps: StepRow[];
  tasks: TaskRow[];
}

export interface SubmissionWithReview extends SubmissionRow {
  review: ReviewRow | null;
}

export interface ReviewQueueItem {
  submission: SubmissionRow;
  task: Pick<TaskRow, 'id' | 'title' | 'task_type' | 'rubric_md' | 'workflow_id'> | null;
  candidate: { id: string; name: string; email: string; year: string } | null;
  review: ReviewRow | null;
}

const ALLOWED_SUBMISSION_MIME = new Set([
  'image/webp',
  'image/png',
  'image/jpeg',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'application/zip',
]);

const WORKFLOWS_CACHE_KEY = 'etc_published_workflows_v1';

export function readCachedWorkflows(): WorkflowBundle[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(WORKFLOWS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkflowBundle[];
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function listPublishedWorkflowsServer(): Promise<WorkflowBundle[]> {
  const supabase = getPublicServerClient();
  if (!supabase) return [];
  try {
    const [{ data: workflows }, { data: steps }, { data: tasks }, { data: events }] = await Promise.all([
      supabase
        .from('workflows')
        .select('*')
        .eq('status', 'published')
        .order('published_at', { ascending: false }),
      supabase.from('steps').select('*').order('position', { ascending: true }),
      supabase.from('tasks').select('*').order('created_at', { ascending: true }),
      supabase.from('events').select('id, slug, title, starts_at, ends_at, previous_event_id').eq('status', 'published'),
    ]);

    const eventMap = new Map<string, WorkflowEventMeta>(
      (events ?? []).map((ev) => [ev.id, ev]),
    );

    const stepsByWf = new Map<string, StepRow[]>();
    for (const s of steps ?? []) {
      const list = stepsByWf.get(s.workflow_id) ?? [];
      list.push(s);
      stepsByWf.set(s.workflow_id, list);
    }

    const tasksByWf = new Map<string, TaskRow[]>();
    for (const t of tasks ?? []) {
      const list = tasksByWf.get(t.workflow_id) ?? [];
      list.push(t);
      tasksByWf.set(t.workflow_id, list);
    }

    return (workflows ?? []).map((wf) => ({
      workflow: wf,
      event: wf.event_id ? (eventMap.get(wf.event_id) ?? null) : null,
      steps: stepsByWf.get(wf.id) ?? [],
      tasks: tasksByWf.get(wf.id) ?? [],
    }));
  } catch {
    return [];
  }
}

export async function listPublishedWorkflows(): Promise<{
  bundles: WorkflowBundle[];
  completedStepIds: Set<string>;
  mySubmissions: Record<string, SubmissionWithReview>;
  signedIn: boolean;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { bundles: [], completedStepIds: new Set(), mySubmissions: {}, signedIn: false };
  }

  const [{ data: workflows, error: wfErr }, { data: steps }, { data: tasks }, { data: events }, { data: sessionData }] =
    await Promise.all([
      supabase
        .from('workflows')
        .select('*')
        .eq('status', 'published')
        .order('published_at', { ascending: false }),
      supabase.from('steps').select('*').order('position', { ascending: true }),
      supabase.from('tasks').select('*').order('created_at', { ascending: true }),
      supabase.from('events').select('id, slug, title, starts_at, ends_at, previous_event_id').eq('status', 'published'),
      supabase.auth.getSession(),
    ]);

  if (wfErr) throw new Error(wfErr.message);

  const eventMap = new Map<string, WorkflowEventMeta>(
    (events ?? []).map((ev) => [ev.id, ev]),
  );

  const stepsByWf = new Map<string, StepRow[]>();
  for (const s of steps ?? []) {
    const list = stepsByWf.get(s.workflow_id) ?? [];
    list.push(s);
    stepsByWf.set(s.workflow_id, list);
  }

  const tasksByWf = new Map<string, TaskRow[]>();
  for (const t of tasks ?? []) {
    const list = tasksByWf.get(t.workflow_id) ?? [];
    list.push(t);
    tasksByWf.set(t.workflow_id, list);
  }

  const bundles: WorkflowBundle[] = (workflows ?? []).map((wf) => ({
    workflow: wf,
    event: wf.event_id ? (eventMap.get(wf.event_id) ?? null) : null,
    steps: stepsByWf.get(wf.id) ?? [],
    tasks: tasksByWf.get(wf.id) ?? [],
  }));

  const signedIn = Boolean(sessionData.session?.user);
  const completedStepIds = new Set<string>();
  const mySubmissions: Record<string, SubmissionWithReview> = {};

  if (sessionData.session?.user) {
    const uid = sessionData.session.user.id;
    const [{ data: prog }, { data: subs }, { data: revs }] = await Promise.all([
      supabase.from('progress').select('step_id').eq('user_id', uid),
      supabase.from('submissions').select('*').eq('user_id', uid),
      supabase.from('reviews').select('*'),
    ]);

    for (const p of prog ?? []) completedStepIds.add(p.step_id);

    const revBySub = new Map<string, ReviewRow>();
    for (const r of revs ?? []) revBySub.set(r.submission_id, r);

    for (const sub of subs ?? []) {
      mySubmissions[sub.task_id] = {
        ...sub,
        review: revBySub.get(sub.id) ?? null,
      };
    }
  }

  try {
    localStorage.setItem(WORKFLOWS_CACHE_KEY, JSON.stringify(bundles));
  } catch {
    // ignore storage errors
  }

  return { bundles, completedStepIds, mySubmissions, signedIn };
}

export async function toggleStepCompleted(stepId: string, complete: boolean): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase unavailable.');

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) throw new Error('Please sign in to save your progress.');

  if (complete) {
    const { error } = await supabase
      .from('progress')
      .upsert(
        { step_id: stepId, user_id: session.user.id },
        { onConflict: 'step_id,user_id', ignoreDuplicates: true },
      );
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from('progress')
      .delete()
      .eq('step_id', stepId)
      .eq('user_id', session.user.id);
    if (error) throw new Error(error.message);
  }
}

export async function uploadPrivateSubmissionFile(
  taskId: string,
  file: File,
): Promise<{ path: string; mimeType: string; bytes: number }> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase unavailable.');

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) throw new Error('Please sign in first.');

  let uploadBlob: Blob = file;
  let mimeType = file.type || 'application/octet-stream';
  let ext = file.name.split('.').pop()?.toLowerCase() || 'bin';

  if (mimeType.startsWith('image/')) {
    const compressed = await compressImageToWebp(file, { maxWidth: 1600, maxBytes: 4_500_000 });
    uploadBlob = compressed.blob;
    mimeType = 'image/webp';
    ext = 'webp';
  } else if (!ALLOWED_SUBMISSION_MIME.has(mimeType)) {
    throw new Error('Allowed files: images, PDF, Markdown, plain text, or ZIP.');
  }

  if (uploadBlob.size > 5 * 1024 * 1024) {
    throw new Error('Submission file must be 5 MB or smaller.');
  }

  const safePath = `${session.user.id}/${taskId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('submissions').upload(safePath, uploadBlob, {
    contentType: mimeType,
    upsert: true,
  });
  if (error) throw new Error(error.message);

  return { path: safePath, mimeType, bytes: uploadBlob.size };
}

export async function saveTaskSubmission(input: {
  taskId: string;
  contentUrl: string;
  contentText: string;
  storagePath?: string | null;
  mimeType?: string | null;
  bytes?: number | null;
  existingId?: string;
}): Promise<SubmissionRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase unavailable.');

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) throw new Error('Please sign in first.');

  const cleanUrl = input.contentUrl.trim() || null;
  const cleanText = input.contentText.trim();
  if (!cleanUrl && !cleanText && !input.storagePath) {
    throw new Error('Provide a link, short summary, or uploaded file.');
  }

  if (input.existingId) {
    const { data, error } = await supabase
      .from('submissions')
      .update({
        content_url: cleanUrl,
        content_text: cleanText,
        storage_path: input.storagePath ?? null,
        mime_type: input.mimeType ?? null,
        bytes: input.bytes ?? null,
      })
      .eq('id', input.existingId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  const { data, error } = await supabase
    .from('submissions')
    .insert({
      task_id: input.taskId,
      user_id: session.user.id,
      content_url: cleanUrl,
      content_text: cleanText,
      storage_path: input.storagePath ?? null,
      mime_type: input.mimeType ?? null,
      bytes: input.bytes ?? null,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function createSignedSubmissionDownload(storagePath: string): Promise<string> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase unavailable.');

  const { data, error } = await supabase.storage
    .from('submissions')
    .createSignedUrl(storagePath, 300);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? 'Could not generate download link.');
  }
  return data.signedUrl;
}

export async function listStaffReviewQueue(): Promise<ReviewQueueItem[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const [{ data: subs, error: subErr }, { data: tasks }, { data: revs }, { data: profs }] =
    await Promise.all([
      supabase.from('submissions').select('*').order('submitted_at', { ascending: false }),
      supabase.from('tasks').select('id, title, task_type, rubric_md, workflow_id'),
      supabase.from('reviews').select('*'),
      supabase.from('profiles').select('id, name, email, year'),
    ]);

  if (subErr) throw new Error(subErr.message);

  const taskMap = new Map((tasks ?? []).map((t) => [t.id, t]));
  const revMap = new Map((revs ?? []).map((r) => [r.submission_id, r]));
  const profMap = new Map((profs ?? []).map((p) => [p.id, p]));

  return (subs ?? []).map((sub) => ({
    submission: sub,
    task: taskMap.get(sub.task_id) ?? null,
    candidate: profMap.get(sub.user_id) ?? null,
    review: revMap.get(sub.id) ?? null,
  }));
}

export async function submitMentorReview(input: {
  submissionId: string;
  decision: 'in_review' | 'approved' | 'changes_requested';
  score: number | null;
  feedbackMd: string;
}): Promise<ReviewRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase unavailable.');

  const { data, error } = await supabase.rpc('review_submission', {
    p_submission_id: input.submissionId,
    p_decision: input.decision,
    p_score: input.score ?? undefined,
    p_rubric_notes: [],
    p_feedback_md: input.feedbackMd,
  });

  if (error) throw new Error(error.message);
  return data;
}

export async function listStaffWorkflows(): Promise<WorkflowBundle[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const [{ data: wfs, error }, { data: steps }, { data: tasks }, { data: events }] = await Promise.all([
    supabase.from('workflows').select('*').order('created_at', { ascending: false }),
    supabase.from('steps').select('*').order('position', { ascending: true }),
    supabase.from('tasks').select('*').order('created_at', { ascending: true }),
    supabase.from('events').select('id, slug, title, starts_at, ends_at, previous_event_id'),
  ]);
  if (error) throw new Error(error.message);

  const eventMap = new Map<string, WorkflowEventMeta>((events ?? []).map((ev) => [ev.id, ev]));

  return (wfs ?? []).map((wf) => ({
    workflow: wf,
    event: wf.event_id ? (eventMap.get(wf.event_id) ?? null) : null,
    steps: (steps ?? []).filter((s) => s.workflow_id === wf.id),
    tasks: (tasks ?? []).filter((t) => t.workflow_id === wf.id),
  }));
}

export async function saveWorkflowAndItems(input: {
  id?: string;
  slug: string;
  title: string;
  summary: string;
  eventId: string | null;
  status: Database['public']['Enums']['event_status'];
  steps: Array<{ title: string; body_md: string }>;
  tasks: Array<{ title: string; task_type: TaskType; description_md: string; rubric_md: string }>;
}): Promise<WorkflowRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase unavailable.');

  const payload = {
    slug: input.slug.trim(),
    title: input.title.trim(),
    summary: input.summary.trim(),
    event_id: input.eventId || null,
    status: input.status,
    published_at: input.status === 'published' ? new Date().toISOString() : null,
  };

  let wf: WorkflowRow;
  if (input.id) {
    const { data, error } = await supabase
      .from('workflows')
      .update(payload)
      .eq('id', input.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    wf = data;
  } else {
    const { data, error } = await supabase.from('workflows').insert(payload).select().single();
    if (error) throw new Error(error.message);
    wf = data;
  }

  // Replace steps & tasks cleanly while preserving published status check
  await supabase.from('steps').delete().eq('workflow_id', wf.id);
  if (input.steps.length > 0) {
    const { error: stepErr } = await supabase.from('steps').insert(
      input.steps
        .filter((s) => s.title.trim())
        .map((s, idx) => ({
          workflow_id: wf.id,
          position: idx + 1,
          title: s.title.trim(),
          body_md: s.body_md,
        })),
    );
    if (stepErr) throw new Error(stepErr.message);
  }

  await supabase.from('tasks').delete().eq('workflow_id', wf.id);
  if (input.tasks.length > 0) {
    const { error: taskErr } = await supabase.from('tasks').insert(
      input.tasks
        .filter((t) => t.title.trim())
        .map((t) => ({
          workflow_id: wf.id,
          title: t.title.trim(),
          task_type: t.task_type,
          description_md: t.description_md,
          rubric_md: t.rubric_md,
        })),
    );
    if (taskErr) throw new Error(taskErr.message);
  }

  return wf;
}
