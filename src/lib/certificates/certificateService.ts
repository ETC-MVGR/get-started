import { getSupabaseClient } from '../supabase/client';
import type { Database, Json } from '../supabase/database.types';
import { compressImageToWebp } from '../media/webpCompress';
import type { NormalizedBox } from './certificateRenderer';

export type CertificateTemplateRow = Database['public']['Tables']['certificate_templates']['Row'];
export type CertificateRow = Database['public']['Tables']['certificates']['Row'];

export interface StudentCertificateItem {
  certificate: CertificateRow;
  template: CertificateTemplateRow | null;
  eventTitle: string;
  eventDate: string | null;
}

export interface VerifyCertificateResult {
  found: boolean;
  serial: string;
  recipient_name: string;
  event_title: string;
  event_date: string | null;
  issued_at: string;
  revoked_at: string | null;
  template_title: string;
}

export interface EventCertCandidate {
  user_id: string;
  name: string;
  email: string;
  year: string;
  name_locked: boolean;
  certificate: CertificateRow | null;
}

function randomSerialSuffix(len = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < len; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < len; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function generateCertificateSerial(): string {
  const year = new Date().getFullYear();
  return `ETC-${year}-${randomSerialSuffix(6)}`;
}

export async function listCertificateTemplates(): Promise<CertificateTemplateRow[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('certificate_templates')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

async function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to encode template image.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadCertificateTemplateImage(file: File): Promise<{
  url: string;
  width: number;
  height: number;
}> {
  const compressed = await compressImageToWebp(file, {
    maxWidth: 1800,
    quality: 0.88,
  });

  const dims = await new Promise<{ width: number; height: number }>((resolve) => {
    const url = URL.createObjectURL(compressed.blob);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth || 1600, height: img.naturalHeight || 1131 });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      resolve({ width: 1600, height: 1131 });
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const path = `templates/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
      const { error } = await supabase.storage
        .from('certificate-templates')
        .upload(path, compressed.blob, {
          contentType: 'image/webp',
          upsert: false,
        });
      if (!error) {
        const { data: pub } = supabase.storage.from('certificate-templates').getPublicUrl(path);
        if (pub?.publicUrl) {
          return { url: pub.publicUrl, width: dims.width, height: dims.height };
        }
      }
    } catch {
      // Fallback to inline WebP data URL if bucket isn't provisioned yet
    }
  }

  const fallbackUrl = await fileToDataUrl(compressed.blob);
  return { url: fallbackUrl, width: dims.width, height: dims.height };
}

export async function saveCertificateTemplate(input: {
  id?: string;
  eventId: string | null;
  title: string;
  templateImageUrl: string;
  imageWidth: number;
  imageHeight: number;
  nameBox: NormalizedBox;
  qrBox: NormalizedBox;
  serialBox: NormalizedBox;
}): Promise<CertificateTemplateRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client unavailable.');

  const { data: sessionData } = await supabase.auth.getSession();
  const uid = sessionData.session?.user?.id;
  if (!uid) throw new Error('Sign in as admin or mentor to save templates.');

  const cleanTitle = input.title.trim();
  if (!cleanTitle) throw new Error('Template title is required.');

  const payload = {
    event_id: input.eventId || null,
    title: cleanTitle,
    template_image_url: input.templateImageUrl,
    image_width: input.imageWidth,
    image_height: input.imageHeight,
    name_box: input.nameBox as unknown as Json,
    qr_box: input.qrBox as unknown as Json,
    serial_box: input.serialBox as unknown as Json,
    created_by: uid,
  };

  if (input.id) {
    const { data, error } = await supabase
      .from('certificate_templates')
      .update(payload)
      .eq('id', input.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  }

  const { data, error } = await supabase
    .from('certificate_templates')
    .insert(payload)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function listEventCertCandidates(eventId: string): Promise<EventCertCandidate[]> {
  const supabase = getSupabaseClient();
  if (!supabase || !eventId) return [];

  const [{ data: regs, error: regErr }, { data: certs }] = await Promise.all([
    supabase
      .from('registrations')
      .select('user_id, status')
      .eq('event_id', eventId)
      .eq('status', 'confirmed'),
    supabase
      .from('certificates')
      .select('*')
      .eq('event_id', eventId)
      .is('revoked_at', null),
  ]);

  if (regErr) throw new Error(regErr.message);
  const userIds = Array.from(new Set((regs ?? []).map((r) => r.user_id)));
  if (userIds.length === 0) return [];

  const { data: profs, error: profErr } = await supabase
    .from('profiles')
    .select('id, name, email, year, name_locked')
    .in('id', userIds);
  if (profErr) throw new Error(profErr.message);

  const certMap = new Map((certs ?? []).map((c) => [c.user_id, c]));
  return (profs ?? []).map((p) => ({
    user_id: p.id,
    name: p.name || p.email,
    email: p.email,
    year: p.year,
    name_locked: Boolean(p.name_locked),
    certificate: certMap.get(p.id) ?? null,
  }));
}

export async function issueCertificateForUser(input: {
  templateId: string;
  eventId: string | null;
  eventTitle?: string;
  userId: string;
  recipientName: string;
}): Promise<CertificateRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client unavailable.');

  const { data: sessionData } = await supabase.auth.getSession();
  const uid = sessionData.session?.user?.id;
  if (!uid) throw new Error('Sign in as admin or mentor to issue certificates.');

  const { data, error } = await supabase
    .from('certificates')
    .insert({
      serial: generateCertificateSerial(),
      template_id: input.templateId,
      event_id: input.eventId || null,
      user_id: input.userId,
      recipient_name: input.recipientName.trim() || 'Student Builder',
      issued_by: uid,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);

  // Award +100 EXP for verified attendance / certification (idempotent via unique index)
  if (input.eventId) {
    try {
      await supabase.from('xp_ledger').insert({
        user_id: input.userId,
        event_id: input.eventId,
        source_type: 'event_attendance',
        points: 100,
        reason: `Attended ${input.eventTitle || 'ETC Event'}`,
        awarded_by: uid,
      });
    } catch {
      // Ignore duplicate attendance award
    }
  }

  return data;
}

export async function listMyCertificates(): Promise<StudentCertificateItem[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data: sessionData } = await supabase.auth.getSession();
  const uid = sessionData.session?.user?.id;
  if (!uid) return [];

  const { data: certs, error } = await supabase
    .from('certificates')
    .select('*')
    .eq('user_id', uid)
    .is('revoked_at', null)
    .order('issued_at', { ascending: false });

  if (error || !certs || certs.length === 0) return [];

  const templateIds = Array.from(new Set(certs.map((c) => c.template_id)));
  const eventIds = Array.from(new Set(certs.map((c) => c.event_id).filter((x): x is string => Boolean(x))));

  const [{ data: templates }, { data: events }] = await Promise.all([
    supabase.from('certificate_templates').select('*').in('id', templateIds),
    eventIds.length > 0
      ? supabase.from('events').select('id, title, starts_at').in('id', eventIds)
      : Promise.resolve({ data: [] as Array<{ id: string; title: string; starts_at: string }> }),
  ]);

  const tmplMap = new Map((templates ?? []).map((t) => [t.id, t]));
  const eventMap = new Map((events ?? []).map((e) => [e.id, e]));

  return certs.map((cert) => {
    const tmpl = tmplMap.get(cert.template_id) ?? null;
    const ev = cert.event_id ? eventMap.get(cert.event_id) : undefined;
    return {
      certificate: cert,
      template: tmpl,
      eventTitle: ev?.title ?? tmpl?.title ?? 'ETC Credential',
      eventDate: ev?.starts_at ?? null,
    };
  });
}

export async function markCertificateDownloaded(certificateId: string): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (!supabase) return false;
  const { error } = await supabase.rpc('mark_certificate_downloaded', {
    p_certificate_id: certificateId,
  });
  return !error;
}

export async function verifyCertificateBySerial(serial: string): Promise<VerifyCertificateResult | null> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Verification service unavailable.');
  const clean = serial.trim().toUpperCase();
  if (!clean) return null;

  const { data, error } = await supabase.rpc('verify_certificate', {
    p_serial: clean,
  });
  if (error) throw new Error(error.message);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || !row.found) return null;
  return row as VerifyCertificateResult;
}

export async function adminUpdateStudentName(input: {
  userId: string;
  name: string;
  keepLocked: boolean;
}): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client unavailable.');
  const cleanName = input.name.trim();
  if (!cleanName) throw new Error('Student name cannot be empty.');

  const { error: profErr } = await supabase
    .from('profiles')
    .update({
      name: cleanName,
      name_locked: input.keepLocked,
      name_locked_at: input.keepLocked ? new Date().toISOString() : null,
    })
    .eq('id', input.userId);
  if (profErr) throw new Error(profErr.message);

  // Sync recipient_name on existing issued certificates for that student
  await supabase
    .from('certificates')
    .update({ recipient_name: cleanName })
    .eq('user_id', input.userId);
}
