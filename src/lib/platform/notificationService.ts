import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { getSupabaseClient } from '../supabase/client';
import type { Database } from '../supabase/database.types';

export type NotificationRow = Database['public']['Tables']['notifications']['Row'];
export type NotificationStyle = 'compact' | 'image' | 'reminder';
export type NotificationPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

const LAST_SEEN_KEY = 'etc_notif_last_seen_ms';
const NOTIF_ENABLED_PREF_KEY = 'etc_notif_enabled_v1';
const NOTIF_PERM_ASKED_KEY = 'etc_notif_perm_asked_v1';
const ANDROID_CHANNEL_ID = 'etc_alerts_v2';
const WEB_CHIME_PATH = '/audio/etc_chime.wav';

let listenerInitialized = false;

function safeImageUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (trimmed.startsWith('https://')) return trimmed;
  return null;
}

function matchesAudience(audience: string, userYear: string, userRole: string): boolean {
  if (!audience || audience === 'all') return true;
  if (audience === 'admins') return userRole === 'admin' || userRole === 'mentor';
  if (audience.startsWith('batch:')) {
    const targetBatch = audience.slice(6).trim();
    return Boolean(userYear) && userYear === targetBatch;
  }
  return true;
}

function shouldDeliverToCurrentUser(
  row: NotificationRow,
  currentUserId: string,
  userYear: string,
  userRole: string,
): boolean {
  // Never notify the admin/mentor who sent the broadcast
  if (currentUserId && row.created_by && row.created_by === currentUserId) {
    return false;
  }
  return matchesAudience(row.audience, userYear, userRole);
}

function playWebChime(): void {
  if (typeof Audio === 'undefined') return;
  try {
    const audio = new Audio(WEB_CHIME_PATH);
    audio.volume = 0.55;
    void audio.play().catch(() => {});
  } catch {
    // Autoplay may be blocked without recent gesture
  }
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
  try {
    localStorage.setItem(NOTIF_PERM_ASKED_KEY, '1');
  } catch {
    // ignore storage errors
  }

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
        const numericId =
          Math.abs(Array.from(item.id).reduce((acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0, 0)) %
          2147483000;

        await LocalNotifications.schedule({
          notifications: [
            {
              id: numericId || Math.floor(Math.random() * 100000),
              title: item.title,
              body: item.body,
              channelId: ANDROID_CHANNEL_ID,
              sound: 'etc_chime.wav',
              schedule: {
                at: new Date(Date.now() + 250),
                allowWhileIdle: item.style === 'reminder',
              },
              extra: { link_url: safeHref },
            },
          ],
        });
      }
    } catch {
      // Ignore native scheduling failures gracefully
    }
    return;
  }

  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      playWebChime();
      const webNotif = new Notification(item.title, {
        body: item.body,
        tag: item.id,
        icon: '/brand/etc.jpg',
        silent: false,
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
}

export async function initNotificationListener(): Promise<void> {
  if (typeof window === 'undefined' || listenerInitialized) return;
  listenerInitialized = true;

  // Clean up any legacy pinned-reminder localStorage from v1
  try {
    localStorage.removeItem('etc_active_reminders_v1');
  } catch {
    // ignore storage errors
  }

  const supabase = getSupabaseClient();
  if (!supabase) return;

  const alreadyAskedOnce = (() => {
    try {
      return localStorage.getItem(NOTIF_PERM_ASKED_KEY) === '1';
    } catch {
      return false;
    }
  })();

  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.createChannel({
        id: ANDROID_CHANNEL_ID,
        name: 'ETC Club Alerts',
        description: 'Event updates, reminders, and campus announcements',
        importance: 5,
        visibility: 1,
        sound: 'etc_chime.wav',
        vibration: true,
        lights: true,
        lightColor: '#0B4CFF',
      });

      const perm = await LocalNotifications.checkPermissions();
      if (
        !alreadyAskedOnce &&
        isNotificationsEnabledPreference() &&
        (perm.display === 'prompt' || perm.display === 'prompt-with-rationale')
      ) {
        try {
          localStorage.setItem(NOTIF_PERM_ASKED_KEY, '1');
        } catch {
          // ignore
        }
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
  } else if (!alreadyAskedOnce && isNotificationsEnabledPreference() && typeof Notification !== 'undefined') {
    if (Notification.permission === 'default') {
      try {
        localStorage.setItem(NOTIF_PERM_ASKED_KEY, '1');
        void Notification.requestPermission().catch(() => {});
      } catch {
        // Ignore browsers blocking prompt outside user gesture
      }
    }
  }

  let currentUserId = '';
  let userYear = '';
  let userRole = 'candidate';
  let signedIn = false;

  const refreshProfileContext = async () => {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user?.id;
    currentUserId = uid || '';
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
        if (shouldDeliverToCurrentUser(row, currentUserId, userYear, userRole)) {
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
        if (shouldDeliverToCurrentUser(row, currentUserId, userYear, userRole)) {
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

  const { error: auditErr } = await supabase.from('audit_log').insert({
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
  if (auditErr) {
    console.warn('Non-fatal audit_log insert warning:', auditErr.message);
  }

  return data as NotificationRow;
}

export async function deleteBroadcastNotification(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase client unavailable.');
  const { error } = await supabase.from('notifications').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
