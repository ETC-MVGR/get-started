import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { getSupabaseClient } from '../supabase/client';

export const APK_CURRENT_VERSION = '1.0.2';
const GITHUB_LATEST_RELEASE_API = 'https://api.github.com/repos/ETC-MVGR/get-started/releases/latest';
const UPDATE_CHECK_KEY = 'etc_apk_update_last_check_ms';
const UPDATE_DISMISSED_TAG_KEY = 'etc_apk_update_dismissed_tag_v1';
const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

let bridgeInitialized = false;
let updatePromptShown = false;

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

function parseSemverTuple(raw: string): [number, number, number] | null {
  const match = raw.trim().match(/(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  if (!match) return null;
  return [
    parseInt(match[1] ?? '0', 10) || 0,
    parseInt(match[2] ?? '0', 10) || 0,
    parseInt(match[3] ?? '0', 10) || 0,
  ];
}

function compareSemver(remote: string, local: string): number {
  const a = parseSemverTuple(remote);
  const b = parseSemverTuple(local);
  if (!a || !b) return 0;
  for (let i = 0; i < 3; i++) {
    const diff = a[i] - b[i];
    if (diff !== 0) return diff;
  }
  return 0;
}

function showApkUpdateBanner(versionTag: string, downloadUrl: string): void {
  if (typeof document === 'undefined' || updatePromptShown) return;
  updatePromptShown = true;

  const overlay = document.createElement('div');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'App update available');
  overlay.style.cssText = [
    'position:fixed',
    'inset:auto 12px calc(14px + env(safe-area-inset-bottom, 0px)) 12px',
    'z-index:9999',
    'max-width:440px',
    'margin:0 auto',
    'background:#fbfaf7',
    'color:#161513',
    'border:1px solid rgba(22,21,19,0.2)',
    'border-radius:16px',
    'padding:16px 18px',
    'box-shadow:0 16px 40px rgba(22,21,19,0.22)',
    'font-family:"Instrument Sans",system-ui,sans-serif',
  ].join(';');

  overlay.innerHTML = `
    <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">
      <div>
        <p style="margin:0;font-family:'Bricolage Grotesque',system-ui,sans-serif;font-size:15px;font-weight:700;letter-spacing:-0.02em;">
          New ETC APK available (${versionTag})
        </p>
        <p style="margin:4px 0 0;font-size:13px;line-height:1.45;color:#5c5850;">
          A newer version of the app is ready on GitHub Releases. Download and install to stay up to date.
        </p>
      </div>
    </div>
    <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:14px;">
      <button type="button" data-apk-later style="height:36px;padding:0 14px;border-radius:9px;border:1px solid rgba(22,21,19,0.18);background:#f5f4f0;color:#161513;font-size:13px;font-weight:600;cursor:pointer;">
        Later
      </button>
      <button type="button" data-apk-download style="height:36px;padding:0 16px;border-radius:9px;border:none;background:#0b4cff;color:#ffffff;font-size:13px;font-weight:600;cursor:pointer;">
        Download APK
      </button>
    </div>
  `;

  document.body.appendChild(overlay);

  const laterBtn = overlay.querySelector<HTMLButtonElement>('[data-apk-later]');
  const dlBtn = overlay.querySelector<HTMLButtonElement>('[data-apk-download]');

  laterBtn?.addEventListener('click', () => {
    try {
      localStorage.setItem(UPDATE_DISMISSED_TAG_KEY, versionTag);
    } catch {
      // ignore storage errors
    }
    overlay.remove();
  });
  dlBtn?.addEventListener('click', async () => {
    try {
      await Browser.open({ url: downloadUrl });
    } catch {
      window.open(downloadUrl, '_blank', 'noopener,noreferrer');
    }
    overlay.remove();
  });
}

export async function checkForApkUpdate(force = false): Promise<void> {
  if (typeof window === 'undefined' || !isNativeAndroid()) return;

  try {
    const lastCheck = Number(localStorage.getItem(UPDATE_CHECK_KEY) || '0');
    if (!force && lastCheck > 0 && Date.now() - lastCheck < UPDATE_CHECK_INTERVAL_MS) {
      return;
    }

    const res = await fetch(GITHUB_LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return;
    localStorage.setItem(UPDATE_CHECK_KEY, String(Date.now()));

    const release = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };
    const tag = release.tag_name?.trim();
    if (!tag) return;

    let currentVersion = APK_CURRENT_VERSION;
    try {
      const info = await App.getInfo();
      if (info?.version && parseSemverTuple(info.version)) {
        currentVersion = info.version;
      }
    } catch {
      // Fallback to APK_CURRENT_VERSION when App.getInfo is unavailable
    }

    if (compareSemver(tag, currentVersion) <= 0) {
      localStorage.removeItem(UPDATE_DISMISSED_TAG_KEY);
      return;
    }

    if (!force && localStorage.getItem(UPDATE_DISMISSED_TAG_KEY) === tag) {
      return;
    }

    const apkAsset = release.assets?.find((a) => a.name?.toLowerCase().endsWith('.apk'));
    const downloadUrl = apkAsset?.browser_download_url || release.html_url;
    if (downloadUrl) {
      showApkUpdateBanner(tag, downloadUrl);
    }
  } catch {
    // Silent when offline or rate-limited
  }
}

/**
 * Initializes Capacitor lifecycle listeners for native Android APK builds:
 * - Deep-link OAuth & password recovery return (`com.etc.mvgr://auth/callback`, `com.etc.mvgr://reset-password`)
 * - Foreground/background state dispatch so WebGL & Clay animations pause cleanly
 * - Background release check on GitHub Releases for newer APK versions
 */
export function initCapacitorBridge(): void {
  if (typeof window === 'undefined' || bridgeInitialized || !Capacitor.isNativePlatform()) {
    return;
  }
  bridgeInitialized = true;

  void App.addListener('appUrlOpen', async ({ url }) => {
    try {
      await Browser.close();
    } catch {
      // Browser may already be closed
    }

    try {
      const parsed = new URL(url);
      const pathHint = `${parsed.host}${parsed.pathname}`.toLowerCase();

      if (pathHint.includes('verify')) {
        window.location.assign(`/verify${parsed.search}`);
        return;
      }

      if (pathHint.includes('reset-password')) {
        const hashOrQuery = `${parsed.search}${parsed.hash}`;
        window.location.assign(`/reset-password${hashOrQuery}`);
        return;
      }

      if (pathHint.includes('auth/callback') || parsed.searchParams.has('code') || parsed.hash.includes('access_token')) {
        const supabase = getSupabaseClient();
        const code = parsed.searchParams.get('code');
        if (supabase && code) {
          await supabase.auth.exchangeCodeForSession(code);
        }
        window.location.assign(`/login?oauth=callback${parsed.hash}`);
      }
    } catch (err) {
      console.error('Capacitor appUrlOpen handling failed:', err);
    }
  });

  void App.addListener('appStateChange', ({ isActive }) => {
    window.dispatchEvent(new CustomEvent('etc:app-state', { detail: { isActive } }));
  });

  window.setTimeout(() => {
    void checkForApkUpdate(false);
  }, 1800);
}
