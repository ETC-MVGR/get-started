export type UserRole = 'candidate' | 'mentor' | 'admin';

export const PUBLIC_ROUTES = [
  '/',
  '/about',
  '/login',
  '/register',
  '/reset-password',
  '/scene-check',
] as const;

export function normalizePathname(pathname: string): string {
  const clean = pathname.split(/[?#]/)[0]?.trim() || '/';
  if (clean.length > 1 && clean.endsWith('/')) {
    return clean.slice(0, -1);
  }
  return clean;
}

export function getRoleHomeRoute(role?: string | null): string {
  if (role === 'admin') return '/admin';
  if (role === 'mentor') return '/workflows#mentor-workbench';
  return '/events';
}

export function isRouteAllowedForRole(pathname: string, role?: string | null): boolean {
  const norm = normalizePathname(pathname);
  if (norm === '/admin/events' || norm.startsWith('/admin/events/')) {
    return role === 'admin';
  }
  if (norm === '/admin' || norm.startsWith('/admin/')) {
    return role === 'admin' || role === 'mentor';
  }
  return true;
}

export function sanitizeNextPath(rawNext?: string | null, role?: string | null): string | null {
  if (!rawNext || typeof rawNext !== 'string') return null;
  const trimmed = rawNext.trim();
  // Restrict strictly to single-origin relative paths; reject protocol-relative `//`, scheme URLs, backslashes, control chars
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return null;
  }

  const norm = normalizePathname(trimmed);
  if (norm === '/login' || norm === '/register' || norm === '/reset-password') {
    return null;
  }

  if (role !== undefined && !isRouteAllowedForRole(norm, role)) {
    return null;
  }

  return trimmed;
}

export function resolveStrictDestination(role?: string | null, rawNext?: string | null): string {
  return sanitizeNextPath(rawNext, role) ?? getRoleHomeRoute(role);
}

export function hasValidLocalSupabaseToken(
  storage: Pick<Storage, 'length' | 'key' | 'getItem'> | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : undefined,
  nowMs = Date.now(),
): boolean {
  if (!storage) return false;
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (!k || !k.startsWith('sb-') || !k.endsWith('-auth-token')) continue;
      const raw = storage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as {
        access_token?: string;
        expires_at?: number;
        currentSession?: { access_token?: string; expires_at?: number };
      };
      const token = parsed?.access_token ?? parsed?.currentSession?.access_token;
      if (!token) continue;
      const expiresAt = parsed?.expires_at ?? parsed?.currentSession?.expires_at;
      if (typeof expiresAt === 'number' && expiresAt * 1000 <= nowMs) {
        continue;
      }
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
