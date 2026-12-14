import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { getSupabaseClient } from '../supabase/client';
import type { Database } from '../supabase/database.types';

export type NotificationRow = Database['public']['Tables']['notifications']['Row'];

const LAST_SEEN_KEY = 'etc_notif_last_seen_ms';
let listenerInitialized = false;

function matchesAudience(audience: string, userYear: string, userRole: string): boolean {
  if (!audience || audience === 'all') return true;
  if (audience === 'admins') return userRole === 'admin' || userRole === 'mentor';
  if (audience.startsWith('batch:')) {
    const targetBatch = audience.slice(6).trim();
    return userYear === targetBatch || userRole === 'admin' || userRole === 'mentor';
  }
  return true;
}

function showInAppToast(item: NotificationRow): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('etc-live-notif-toast');
  existing?.remove();

  const toast = document.createElement('div');
  toast.id = 'etc-live-notif-toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.style.cssText = [
    'position:fixed',
    'top:calc(14px + env(safe-area-inset-top, 0px))',
    'right:14px',
    'left:14px',
    'max-width:380px',
    'margin-left:auto',
    'z-index:9998',
    'background:#fbfaf7',
    'color:#161513',
    'border:1px solid rgba(11,76,255,0.35)',
    'border-radius:14px',
    'padding:14px 16px',
    'box-shadow:0 16px 38px rgba(22,21,19,0.2)',
    'font-family:"Instrument Sans",system-ui,sans-serif',
  ].join(';');

  const safeTitle = item.title.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c] || c));
  const safeBody = item.body.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c] || c));
  const safeHref = item.link_url?.startsWith('/') ? item.link_url : '/events';

  toast.innerHTML = `
    <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
      <div style="min-width:0;">
        <p style="margin:0;font-family:'Bricolage Grotesque',system-ui,sans-serif;font-size:14px;font-weight:700;color:#0b4cff;">
          ${safeTitle}
        </p>
        <p style="margin:4px 0 0;font-size:12.5px;line-height:1.45;color:#5c5850;">
          ${safeBody}
        </p>
      </div>
      <button type="button" data-notif-close aria-label="Dismiss notification" style="border:none;background:transparent;color:#5c5850;font-size:16px;line-height:1;cursor:pointer;padding:2px 4px;">×</button>
    </div>
    <div style="margin-top:10px;display:flex;justify-content:flex-end;">
      <a href="${safeHref}" style="font-size:12px;font-weight:600;color:#0b4cff;text-decoration:none;">Open</a>
    </div>
  `;

  document.body.appendChild(toast);
  toast.querySelector('[data-notif-close]')?.addEventListener('click', () => toast.remove());
  window.setTimeout(() => toast.remove(), 7500);
}

async function deliverNotification(item: NotificationRow): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === 'granted') {
        const numericId = Math.abs(
          Array.from(item.id).reduce((acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0, 0),
        ) % 2147483000;

        await LocalNotifications.schedule({
          notifications: [
            {
              id: numericId || Math.floor(Math.random() * 100000),
              title: item.title,
              body: item.body,
              schedule: { at: new Date(Date.now() + 200) },
              extra: { link_url: item.link_url || '/events' },
            },
          ],
        });
      }
    } catch {
      // Fallback to in-app toast if native tray fails
    }
  }
  showInAppToast(item);
}

export async function initNotificationListener(): Promise<void> {
  if (typeof window === 'undefined' || listenerInitialized) return;
  listenerInitialized = true;

  const supabase = getSupabaseClient();
  if (!supabase) return;

  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === 'prompt' || perm.display === 'prompt-with-rationale') {
        await LocalNotifications.requestPermissions();
      }
      await LocalNotifications.addListener('localNotificationActionPerformed', (ev) => {
        const link = ev.notification?.extra?.link_url;
        if (typeof link === 'string' && link.startsWith('/')) {
          window.location.assign(link);
        }
      });
    } catch {
      // Ignore on unsupported runtimes
    }
  }

  let userYear = '';
  let userRole = 'candidate';
  let signedIn = false;

  const refreshProfileContext = async () => {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    signedIn = Boolean(uid);
    if (!uid) return;
    const { data: prof } = await supabase
      .from('profiles')
      .select('year, role')
      .eq('id', uid)
      .maybeSingle();
    if (prof) {
      userYear = prof.year || '';
      userRole = prof.role || 'candidate';
    }
  };

  const checkMissed = async () => {
    if (!signedIn) return;
    let lastSeen = 0;
    try {
      lastSeen = Number(localStorage.getItem(LAST_SEEN_KEY) || '0');
      if (!lastSeen) {
        localStorage.setItem(LAST_SEEN_KEY, String(Date.now()));
        return;
      }
    } catch {
      return;
    }

    const sinceIso = new Date(lastSeen).toISOString();
    const { data: rows } = await supabase
      .from('notifications')
      .select('*')
      .gt('created_at', sinceIso)
      .order('created_at', { ascending: true })
      .limit(5);

    if (rows && rows.length > 0) {
      let newestMs = lastSeen;
      for (const row of rows) {
        const rowMs = new Date(row.created_at).getTime();
        if (rowMs > newestMs) newestMs = rowMs;
        if (matchesAudience(row.audience, userYear, userRole)) {
          await deliverNotification(row);
        }
      }
      try {
        localStorage.setItem(LAST_SEEN_KEY, String(newestMs));
      } catch {
        // ignore storage error
      }
    }
  };

  await refreshProfileContext();
  await checkMissed();

  supabase
    .channel('etc-live-notifications')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications' },
      async (payload) => {
        if (!signedIn) return;
        const row = payload.new as NotificationRow;
        if (!row?.id) return;
        try {
          localStorage.setItem(LAST_SEEN_KEY, String(new Date(row.created_at).getTime()));
        } catch {
          // ignore
        }
        if (matchesAudience(row.audience, userYear, userRole)) {
          await deliverNotification(row);
        }
      },
    )
    .subscribe();

  window.addEventListener('etc:app-state', (ev) => {
    const detail = (ev as CustomEvent<{ isActive?: boolean }>).detail;
    if (detail?.isActive) {
      void checkMissed();
    }
  });
}

export async function listRecentNotifications(limit = 20): Promise<NotificationRow[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as NotificationRow[];
}

export async function sendBroadcastNotification(input: {
  title: string;
  body: string;
  linkUrl: string;
  audience: string;
}): Promise<NotificationRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client unavailable.');

  const { data: sessionData } = await supabase.auth.getSession();
  const uid = sessionData.session?.user?.id;
  if (!uid) throw new Error('Sign in as admin or mentor to send notifications.');

  const cleanTitle = input.title.trim();
  const cleanBody = input.body.trim();
  const cleanLink = input.linkUrl.trim().startsWith('/') ? input.linkUrl.trim() : '/events';
  const cleanAudience = input.audience.trim() || 'all';

  if (!cleanTitle || !cleanBody) {
    throw new Error('Notification title and message are required.');
  }

  const { data, error } = await supabase
    .from('notifications')
    .insert({
      title: cleanTitle,
      body: cleanBody,
      link_url: cleanLink,
      audience: cleanAudience,
      created_by: uid,
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);

  await supabase.from('audit_log').insert({
    actor_id: uid,
    action: 'notification.send',
    entity_type: 'notification',
    entity_id: data.id,
    metadata: { title: cleanTitle, audience: cleanAudience, link_url: cleanLink },
  });

  return data as NotificationRow;
}

export async function deleteBroadcastNotification(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client unavailable.');
  const { error } = await supabase.from('notifications').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
