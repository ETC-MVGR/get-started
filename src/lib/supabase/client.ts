import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

let browserClient: SupabaseClient<Database> | null = null;
let authListenerBound = false;

export const AUTH_SESSION_FLAG_KEY = 'etc_auth_session';

export function hasSupabaseConfig(): boolean {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(url && key && !url.includes('your-project-ref') && !key.includes('your-supabase-anon-key'));
}

export function syncSessionFlag(session: Session | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (session?.user) {
      localStorage.setItem(
        AUTH_SESSION_FLAG_KEY,
        JSON.stringify({
          id: session.user.id,
          email: session.user.email ?? '',
          name:
            (session.user.user_metadata?.name as string | undefined) ??
            (session.user.user_metadata?.full_name as string | undefined) ??
            '',
        }),
      );
    } else {
      localStorage.removeItem(AUTH_SESSION_FLAG_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

export function getSupabaseClient(): SupabaseClient<Database> | null {
  if (typeof window === 'undefined' || !hasSupabaseConfig()) {
    return null;
  }

  if (!browserClient) {
    browserClient = createClient<Database>(
      import.meta.env.PUBLIC_SUPABASE_URL,
      import.meta.env.PUBLIC_SUPABASE_ANON_KEY,
      {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true,
          // Static Astro routes have no SSR cookie store; implicit tokens allow email reset/signup
          // links to work even when opened from a different mobile app or browser.
          flowType: 'implicit',
        },
      },
    );
  }

  if (!authListenerBound) {
    authListenerBound = true;
    browserClient.auth.onAuthStateChange((_event, session) => {
      syncSessionFlag(session);
      window.dispatchEvent(new CustomEvent('etc:auth-changed', { detail: { session } }));
    });
    void browserClient.auth.getSession().then(({ data }) => {
      syncSessionFlag(data.session);
    });
  }

  return browserClient;
}

/**
 * Anonymous read-only client safe for Astro build-time / SSR frontmatter
 * (no localStorage or auth persistence).
 */
export function getPublicServerClient(): SupabaseClient<Database> | null {
  if (!hasSupabaseConfig()) return null;
  return createClient<Database>(
    import.meta.env.PUBLIC_SUPABASE_URL,
    import.meta.env.PUBLIC_SUPABASE_ANON_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
}
