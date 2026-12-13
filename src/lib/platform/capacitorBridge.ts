import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { getSupabaseClient } from '../supabase/client';

let bridgeInitialized = false;

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * Initializes Capacitor lifecycle listeners for native Android APK builds:
 * - Deep-link OAuth & password recovery return (`com.etc.mvgr://auth/callback`, `com.etc.mvgr://reset-password`)
 * - Foreground/background state dispatch so WebGL & Clay animations pause cleanly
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
}
