import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { getSupabaseClient } from '../supabase/client';
import type { Database } from '../supabase/database.types';

export type NotificationRow = Database['public']['Tables']['notifications']['Row'];
export type NotificationStyle = 'compact' | 'image' | 'reminder';
export type NotificationPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

const LAST_SEEN_KEY = 'etc_notif_last_seen_ms';
const ACTIVE_REMINDERS_KEY = 'etc_active_reminders_v1';
const NOTIF_ENABLED_PREF_KEY = 'etc_notif_enabled_v1';
let listenerInitialized = false;
let reminderTimerId: number | null = null;

interface StoredReminder {
  item: NotificationRow;
  nextPingAt: number;
}

function escapeHtml(raw: string): string {
  return raw.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c] || c));
}

function safeImageUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (trimmed.startsWith('https://')) return trimmed;
  return null;
}

function normalizeStyle(raw?: string | null): NotificationStyle {
  if (raw === 'image' || raw === 'reminder') return raw;
  return 'compact';
}

function readReminders(): StoredReminder[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ACTIVE_REMINDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredReminder[]) : [];
  } catch {
    return [];
  }
}

function writeReminders(list: StoredReminder[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (list.length === 0) localStorage.removeItem(ACTIVE_REMINDERS_KEY);
    else localStorage.setItem(ACTIVE_REMINDERS_KEY, JSON.stringify(list.slice(0, 6)));
  } catch {
    // ignore storage errors
  }
}

function saveActiveReminder(item: NotificationRow): void {
  const intervalMs = Math.max(1, item.repeat_minutes || 5) * 60_000;
  const list = readReminders().filter((r) => r.item?.id !== item.id);
  list.unshift({ item, nextPingAt: Date.now() + intervalMs });
  writeReminders(list);
}

function dismissActiveReminder(id: string): void {
  const next = readReminders().filter((r) => r.item?.id !== id);
  writeReminders(next);
  if (Capacitor.isNativePlatform()) {
    const numericId = Math.abs(
      Array.from(id).reduce((acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0, 0),
    ) % 2147483000;
    void LocalNotifications.cancel({ notifications: [{ id: numericId }] }).catch(() => {});
  }
}

function snoozeActiveReminder(item: NotificationRow): void {
  const delayMs = Math.max(1, item.repeat_minutes || 5) * 60_000;
  const list = readReminders().filter((r) => r.item?.id !== item.id);
  list.unshift({ item, nextPingAt: Date.now() + delayMs });
  writeReminders(list);
}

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
  const style = normalizeStyle(item.style);
  const existing = document.getElementById('etc-live-notif-toast');
  existing?.remove();

  const toast = document.createElement('div');
  toast.id = 'etc-live-notif-toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', style === 'reminder' ? 'assertive' : 'polite');

  const safeTitle = escapeHtml(item.title);
  const safeBody = escapeHtml(item.body);
  const safeHref = item.link_url?.startsWith('/') ? item.link_url : '/events';
  const imgSrc = safeImageUrl(item.image_url);

  if (style === 'compact') {
    // 1. Compact Small-Text Pill Toast
    toast.style.cssText = [
      'position:fixed',
      'top:calc(14px + env(safe-area-inset-top, 0px))',
      'right:14px',
      'left:14px',
      'max-width:340px',
      'margin-left:auto',
      'z-index:9998',
      'background:#ffffff',
      'color:#161513',
      'border:1px solid rgba(22,21,19,0.16)',
      'border-radius:9999px',
      'padding:9px 14px',
      'box-shadow:0 10px 28px rgba(22,21,19,0.12)',
      'font-family:"Instrument Sans",system-ui,sans-serif',
    ].join(';');

    toast.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
          <span style="width:7px;height:7px;border-radius:9999px;background:#0b4cff;flex-shrink:0;"></span>
          <p style="margin:0;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#161513;">
            <strong style="font-weight:700;">${safeTitle}</strong>
            <span style="color:#5c5850;margin-left:6px;">${safeBody}</span>
          </p>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
          <a href="${safeHref}" style="font-size:11.5px;font-weight:600;color:#0b4cff;text-decoration:none;">Open</a>
          <button type="button" data-notif-close aria-label="Dismiss notification" style="border:none;background:transparent;color:#5c5850;font-size:15px;line-height:1;cursor:pointer;padding:0 2px;">×</button>
        </div>
      </div>
    `;

    document.body.appendChild(toast);
    toast.querySelector('[data-notif-close]')?.addEventListener('click', () => toast.remove());
    window.setTimeout(() => toast.remove(), 6000);
    return;
  }

  if (style === 'image' && imgSrc) {
    // 2. Rich Image Card Notification
    toast.style.cssText = [
      'position:fixed',
      'top:calc(14px + env(safe-area-inset-top, 0px))',
      'right:14px',
      'left:14px',
      'max-width:400px',
      'margin-left:auto',
      'z-index:9998',
      'background:#ffffff',
      'color:#161513',
      'border:1px solid rgba(22,21,19,0.14)',
      'border-radius:16px',
      'padding:12px',
      'box-shadow:0 18px 42px rgba(22,21,19,0.16)',
      'font-family:"Instrument Sans",system-ui,sans-serif',
    ].join(';');

    toast.innerHTML = `
      <div style="display:flex;align-items:flex-start;gap:12px;">
        <img src="${escapeHtml(imgSrc)}" alt="" width="64" height="64" style="width:64px;height:64px;border-radius:10px;object-fit:cover;flex-shrink:0;border:1px solid rgba(22,21,19,0.1);" />
        <div style="min-width:0;flex:1;">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
            <p style="margin:0;font-family:'Bricolage Grotesque',system-ui,sans-serif;font-size:14px;font-weight:700;color:#161513;">
              ${safeTitle}
            </p>
            <button type="button" data-notif-close aria-label="Dismiss notification" style="border:none;background:transparent;color:#5c5850;font-size:16px;line-height:1;cursor:pointer;padding:0 2px;">×</button>
          </div>
          <p style="margin:4px 0 0;font-size:12.5px;line-height:1.45;color:#5c5850;">
            ${safeBody}
          </p>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;">
            <a href="${safeHref}" style="font-size:12px;font-weight:600;color:#0b4cff;text-decoration:none;">View details</a>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(toast);
    toast.querySelector('[data-notif-close]')?.addEventListener('click', () => toast.remove());
    window.setTimeout(() => toast.remove(), 9000);
    return;
  }

  if (style === 'reminder') {
    // 3. Persistent Keep-Reminding Notifier
    saveActiveReminder(item);
    toast.style.cssText = [
      'position:fixed',
      'bottom:calc(16px + env(safe-area-inset-bottom, 0px))',
      'right:14px',
      'left:14px',
      'max-width:400px',
      'margin-left:auto',
      'z-index:9998',
      'background:#ffffff',
      'color:#161513',
      'border:1.5px solid #0b4cff',
      'border-radius:16px',
      'padding:14px 16px',
      'box-shadow:0 20px 44px rgba(11,76,255,0.18)',
      'font-family:"Instrument Sans",system-ui,sans-serif',
    ].join(';');

    const repeatNote =
      item.repeat_minutes > 0
        ? `Reminds every ${item.repeat_minutes}m until dismissed`
        : 'Pinned until dismissed';

    toast.innerHTML = `
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
        <div style="min-width:0;">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
            <span style="width:8px;height:8px;border-radius:9999px;background:#9e2f2c;display:inline-block;"></span>
            <span style="font-size:11px;font-weight:700;color:#0b4cff;">Reminder</span>
            <span style="font-size:11px;color:#5c5850;">${escapeHtml(repeatNote)}</span>
          </div>
          <p style="margin:0;font-family:'Bricolage Grotesque',system-ui,sans-serif;font-size:14.5px;font-weight:700;color:#161513;">
            ${safeTitle}
          </p>
          <p style="margin:4px 0 0;font-size:12.5px;line-height:1.45;color:#5c5850;">
            ${safeBody}
          </p>
        </div>
      </div>
      <div style="margin-top:12px;display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
        <button type="button" data-notif-snooze style="border:1px solid rgba(22,21,19,0.16);background:#fbfaf7;color:#161513;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:600;cursor:pointer;">Snooze</button>
        <button type="button" data-notif-ack style="border:1px solid rgba(22,21,19,0.16);background:#ffffff;color:#5c5850;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:600;cursor:pointer;">Dismiss</button>
        <a href="${safeHref}" data-notif-open style="background:#0b4cff;color:#ffffff;border-radius:8px;padding:6px 12px;font-size:12px;font-weight:600;text-decoration:none;">Open</a>
      </div>
    `;

    document.body.appendChild(toast);
    toast.querySelector('[data-notif-snooze]')?.addEventListener('click', () => {
      snoozeActiveReminder(item);
      toast.remove();
    });
    toast.querySelector('[data-notif-ack]')?.addEventListener('click', () => {
      dismissActiveReminder(item.id);
      toast.remove();
    });
    toast.querySelector('[data-notif-open]')?.addEventListener('click', () => {
      dismissActiveReminder(item.id);
    });
    return;
  }

  // Fallback standard text card (when style === 'image' without image_url)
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

export function isNotificationsEnabledPreference(): boolean {
  if (typeof localStorage === 'undefined') return true;
  try {
    return localStorage.getItem(NOTIF_ENABLED_PREF_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setNotificationsEnabledPreference(enabled: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(NOTIF_ENABLED_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

function mapNativePermission(display?: string): NotificationPermissionState {
  if (display === 'granted') return 'granted';
  if (display === 'denied') return 'denied';
  return 'prompt';
}

export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined') return 'unsupported';
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      return mapNativePermission(perm.display);
    } catch {
      return 'unsupported';
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined') return 'unsupported';
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.requestPermissions();
      const mapped = mapNativePermission(perm.display);
      if (mapped === 'granted') setNotificationsEnabledPreference(true);
      return mapped;
    } catch {
      return 'unsupported';
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    const mapped: NotificationPermissionState =
      result === 'granted' ? 'granted' : result === 'denied' ? 'denied' : 'prompt';
    if (mapped === 'granted') setNotificationsEnabledPreference(true);
    return mapped;
  } catch {
    return 'unsupported';
  }
}

async function deliverNotification(item: NotificationRow): Promise<void> {
  if (!isNotificationsEnabledPreference()) return;
  const safeHref = item.link_url?.startsWith('/') ? item.link_url : '/events';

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
              schedule:
                item.style === 'reminder' && item.repeat_minutes > 0
                  ? { at: new Date(Date.now() + 250), repeats: true, every: 'minute' }
                  : { at: new Date(Date.now() + 200) },
              extra: { link_url: safeHref },
            },
          ],
        });
      }
    } catch {
      // Fallback to in-app toast if native tray fails
    }
  } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      const webNotif = new Notification(item.title, {
        body: item.body,
        tag: item.id,
      });
      webNotif.onclick = () => {
        window.focus();
        window.location.assign(safeHref);
        webNotif.close();
      };
    } catch {
      // Ignore browser notification errors in restricted contexts
    }
  }
  showInAppToast(item);
}

function startReminderHeartbeat(): void {
  if (typeof window === 'undefined' || reminderTimerId !== null) return;

  // Surface any active pinned reminders on initial mount
  const active = readReminders();
  if (active.length > 0 && active[0]?.item) {
    showInAppToast(active[0].item);
  }

  reminderTimerId = window.setInterval(() => {
    const now = Date.now();
    const list = readReminders();
    const due = list.find((r) => r.nextPingAt <= now);
    if (due?.item) {
      saveActiveReminder(due.item);
      showInAppToast(due.item);
    }
  }, 20_000);
}

export async function initNotificationListener(): Promise<void> {
  if (typeof window === 'undefined' || listenerInitialized) return;
  listenerInitialized = true;
  startReminderHeartbeat();

  const supabase = getSupabaseClient();
  if (!supabase) return;

  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (
        isNotificationsEnabledPreference() &&
        (perm.display === 'prompt' || perm.display === 'prompt-with-rationale')
      ) {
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
  style?: NotificationStyle;
  imageUrl?: string | null;
  repeatMinutes?: number;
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
  const cleanStyle: NotificationStyle = input.style ?? 'compact';
  const cleanImage = cleanStyle === 'image' ? safeImageUrl(input.imageUrl) : null;
  const cleanRepeat =
    cleanStyle === 'reminder' ? Math.max(0, Math.round(Number(input.repeatMinutes ?? 0))) : 0;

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
      style: cleanStyle,
      image_url: cleanImage,
      repeat_minutes: cleanRepeat,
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
    metadata: {
      title: cleanTitle,
      audience: cleanAudience,
      link_url: cleanLink,
      style: cleanStyle,
    },
  });

  return data as NotificationRow;
}

export async function deleteBroadcastNotification(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client unavailable.');
  const { error } = await supabase.from('notifications').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
