import { getSupabaseClient } from '../supabase/client';
import type { Database } from '../supabase/database.types';

export type XpLedgerRow = Database['public']['Tables']['xp_ledger']['Row'];

export interface XpRankTier {
  name: string;
  minXp: number;
  nextXp: number;
  accent: string;
}

export interface XpSummary {
  totalXp: number;
  eventsXp: number;
  submissionsXp: number;
  bonusXp: number;
  eventsCount: number;
  submissionsCount: number;
  tier: XpRankTier;
  progressPct: number;
  entries: XpLedgerRow[];
}

const RANK_TIERS: XpRankTier[] = [
  { name: 'Initiate', minXp: 0, nextXp: 150, accent: '#0b4cff' },
  { name: 'Builder', minXp: 150, nextXp: 400, accent: '#0f766e' },
  { name: 'Architect', minXp: 400, nextXp: 800, accent: '#9e2f2c' },
  { name: 'Vanguard', minXp: 800, nextXp: 1400, accent: '#0b4cff' },
  { name: 'Luminary', minXp: 1400, nextXp: 2500, accent: '#161513' },
];

export function resolveRankTier(totalXp: number): { tier: XpRankTier; progressPct: number } {
  let current = RANK_TIERS[0];
  for (const t of RANK_TIERS) {
    if (totalXp >= t.minXp) current = t;
  }
  const span = Math.max(1, current.nextXp - current.minXp);
  const progressPct = Math.min(100, Math.max(4, Math.round(((totalXp - current.minXp) / span) * 100)));
  return { tier: current, progressPct };
}

export async function getMyXpSummary(): Promise<XpSummary> {
  const baseTier = RANK_TIERS[0];
  const empty: XpSummary = {
    totalXp: 0,
    eventsXp: 0,
    submissionsXp: 0,
    bonusXp: 0,
    eventsCount: 0,
    submissionsCount: 0,
    tier: baseTier,
    progressPct: 0,
    entries: [],
  };

  const supabase = getSupabaseClient();
  if (!supabase) return empty;

  const { data: sessionData } = await supabase.auth.getSession();
  const uid = sessionData.session?.user?.id;
  if (!uid) return empty;

  const { data, error } = await supabase
    .from('xp_ledger')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error || !data) return empty;

  let totalXp = 0;
  let eventsXp = 0;
  let submissionsXp = 0;
  let bonusXp = 0;
  let eventsCount = 0;
  let submissionsCount = 0;

  for (const row of data) {
    totalXp += row.points;
    if (row.source_type === 'event_attendance') {
      eventsXp += row.points;
      eventsCount += 1;
    } else if (row.source_type === 'submission_approved') {
      submissionsXp += row.points;
      submissionsCount += 1;
    } else {
      bonusXp += row.points;
    }
  }

  const { tier, progressPct } = resolveRankTier(totalXp);
  return {
    totalXp,
    eventsXp,
    submissionsXp,
    bonusXp,
    eventsCount,
    submissionsCount,
    tier,
    progressPct: totalXp === 0 ? 0 : progressPct,
    entries: data,
  };
}

export async function awardSubmissionXp(
  userId: string,
  submissionId: string,
  taskTitle: string,
  points = 50,
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase || !userId || !submissionId) return;

  const { data: sessionData } = await supabase.auth.getSession();
  const actorId = sessionData.session?.user?.id ?? null;

  try {
    await supabase.from('xp_ledger').insert({
      user_id: userId,
      submission_id: submissionId,
      source_type: 'submission_approved',
      points,
      reason: `Approved submission: ${taskTitle || 'Workflow Task'}`,
      awarded_by: actorId,
    });
  } catch {
    // Ignore duplicate award or pending migration
  }
}
