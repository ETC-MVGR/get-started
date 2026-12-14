import type { Session } from '@supabase/supabase-js';
import { Browser } from '@capacitor/browser';
import { isNativeApp } from '../platform/capacitorBridge';
import { getSupabaseClient, hasSupabaseConfig, syncSessionFlag } from '../supabase/client';
import {
  resolveStrictDestination,
  sanitizeNextPath,
} from '../auth/accessRouting';
import {
  mockForgotPassword,
  mockLogin,
  mockRegister,
  type AuthResult,
  type LoginPayload,
  type RegisterPayload,
} from './mockRegisterApi';

export interface ClayAuthResult extends AuthResult {
  requiresEmailVerification?: boolean;
  emailAlreadyExists?: boolean;
}

export interface OAuthCallbackStatus {
  isCallback: boolean;
  ok: boolean;
  name?: string;
  email?: string;
  redirectTo?: string;
  errorMessage?: string;
}

export interface RecoveryVerificationStatus {
  ok: boolean;
  maskedEmail?: string;
  errorMessage?: string;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too short' | 'Weak' | 'Fair' | 'Strong' | 'Very strong';
  valid: boolean;
  checks: {
    length: boolean;
    lower: boolean;
    upper: boolean;
    number: boolean;
    symbol: boolean;
  };
}

let verifiedRecoveryProof = false;

export function maskEmail(rawEmail?: string | null): string {
  const email = (rawEmail ?? '').trim();
  const at = email.indexOf('@');
  if (at <= 0) return 'your account';
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const visible = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(3, Math.min(6, local.length - 1)))}@${domain}`;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const length = password.length >= 10 && password.length <= 128;
  const lower = /[a-z]/.test(password);
  const upper = /[A-Z]/.test(password);
  const number = /[0-9]/.test(password);
  const symbol = /[^A-Za-z0-9]/.test(password);
  const varietyCount = [lower, upper, number, symbol].filter(Boolean).length;

  let score: 0 | 1 | 2 | 3 | 4 = 0;
  if (!length) {
    score = password.length >= 6 ? 1 : 0;
  } else if (varietyCount <= 1) {
    score = 1;
  } else if (varietyCount === 2) {
    score = 2;
  } else if (varietyCount === 3) {
    score = 3;
  } else {
    score = 4;
  }

  const label =
    score === 0
      ? 'Too short'
      : score === 1
        ? 'Weak'
        : score === 2
          ? 'Fair'
          : score === 3
            ? 'Strong'
            : 'Very strong';

  return {
    score,
    label,
    valid: length && varietyCount >= 3,
    checks: { length, lower, upper, number, symbol },
  };
}

const RECOVERY_PROOF_STORAGE_KEY = 'etc_recovery_proof';

function writeRecoverySessionProof(userId: string): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(
      RECOVERY_PROOF_STORAGE_KEY,
      JSON.stringify({ uid: userId, exp: Date.now() + 15 * 60_000 }),
    );
  } catch {
    // ignore storage restriction
  }
}

function readRecoverySessionProof(userId?: string | null): boolean {
  if (typeof window === 'undefined' || !userId) return false;
  try {
    const raw = sessionStorage.getItem(RECOVERY_PROOF_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { uid?: string; exp?: number };
    return parsed.uid === userId && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function clearRecoverySessionProof(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(RECOVERY_PROOF_STORAGE_KEY);
  } catch {
    // ignore storage restriction
  }
}

function hasRecoveryAmrClaim(accessToken?: string | null): boolean {
  if (!accessToken) return false;
  const parts = accessToken.split('.');
  if (parts.length !== 3) return false;
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? b64 : `${b64}${'='.repeat(4 - (b64.length % 4))}`;
    const payload = JSON.parse(atob(pad)) as { amr?: Array<{ method?: string } | string> };
    if (!Array.isArray(payload.amr)) return false;
    return payload.amr.some((entry) => {
      const m = typeof entry === 'string' ? entry : entry?.method;
      return m === 'recovery' || m === 'otp';
    });
  } catch {
    return false;
  }
}

const OAUTH_NEXT_STORAGE_KEY = 'etc_auth_next';

export function resolveSafeNextPath(rawNext?: string | null, role?: string | null): string | null {
  return sanitizeNextPath(rawNext, role);
}

export function getRequestedNextPath(role?: string | null): string | null {
  if (typeof window === 'undefined') return null;
  const fromQuery = sanitizeNextPath(new URLSearchParams(window.location.search).get('next'), role);
  if (fromQuery) return fromQuery;
  try {
    return sanitizeNextPath(sessionStorage.getItem(OAUTH_NEXT_STORAGE_KEY), role);
  } catch {
    return null;
  }
}

async function resolvePostAuthDestination(
  supabase: ReturnType<typeof getSupabaseClient>,
  userId?: string | null,
  explicitNext?: string | null,
): Promise<string> {
  let role: string | null = 'candidate';
  if (supabase && userId) {
    const { data: prof } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();
    role = prof?.role ?? 'candidate';
  }

  const rawNext =
    sanitizeNextPath(explicitNext) ??
    (typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('next')
      : null) ??
    (() => {
      try {
        return typeof window !== 'undefined' ? sessionStorage.getItem(OAUTH_NEXT_STORAGE_KEY) : null;
      } catch {
        return null;
      }
    })();

  try {
    sessionStorage.removeItem(OAUTH_NEXT_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }

  return resolveStrictDestination(role, rawNext);
}

export async function getAuthenticatedRedirectIfActive(): Promise<string | null> {
  if (hasExplicitMockParam() || !hasSupabaseConfig()) return null;
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user?.id;
  if (!userId) return null;
  return resolvePostAuthDestination(supabase, userId);
}

function hasExplicitMockParam(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.has('mock') || Boolean(window.__clayRegisterMock?.mode);
}

export async function registerUser(payload: RegisterPayload): Promise<ClayAuthResult> {
  if (hasExplicitMockParam() || !hasSupabaseConfig()) {
    return mockRegister(payload);
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, message: 'Auth client unavailable. Check configuration.' };
  }

  const emailRedirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}/login?verified=1` : undefined;

  const batchYear = payload.year?.trim() ?? '';
  const { data, error } = await supabase.auth.signUp({
    email: payload.email.trim(),
    password: payload.password,
    options: {
      emailRedirectTo,
      data: {
        name: payload.name.trim(),
        batch_year: batchYear,
      },
    },
  });

  if (error) {
    const lower = error.message.toLowerCase();
    const exists = lower.includes('already registered') || lower.includes('already exists');
    const rateLimited = lower.includes('rate limit') || lower.includes('too many');
    return {
      ok: false,
      emailAlreadyExists: exists,
      message: exists
        ? 'This email is already registered. Try signing in instead.'
        : rateLimited
          ? 'Email limit reached for this hour. Wait a little while or sign in with Google.'
          : error.message || "Couldn't file that, try again",
    };
  }

  // Supabase returns identities: [] when email enumeration protection catches an existing confirmed user
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return {
      ok: false,
      emailAlreadyExists: true,
      message: 'This email is already registered. Try signing in instead.',
    };
  }

  if (!data.session && data.user) {
    return {
      ok: true,
      requiresEmailVerification: true,
      message: `Sheet created! Confirm the link sent to ${payload.email.trim()} to sign in.`,
    };
  }

  const metaBatch = typeof data.user?.user_metadata?.batch_year === 'string'
    ? data.user.user_metadata.batch_year.trim()
    : '';
  if (data.session?.user?.id && metaBatch) {
    await supabase
      .from('profiles')
      .update({ year: metaBatch })
      .eq('id', data.session.user.id)
      .eq('year', '');
  }

  syncSessionFlag(data.session);
  const redirectTo = await resolvePostAuthDestination(supabase, data.user?.id);
  return {
    ok: true,
    redirectTo,
    message: `Filed in! Welcome, ${payload.name.trim()}.`,
  };
}

export async function loginUser(payload: LoginPayload): Promise<ClayAuthResult> {
  if (hasExplicitMockParam() || !hasSupabaseConfig()) {
    const res = await mockLogin(payload);
    if (res.ok) {
      res.redirectTo = getRequestedNextPath() ?? res.redirectTo ?? '/events';
    }
    return res;
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, message: 'Auth client unavailable. Check configuration.' };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: payload.email.trim(),
    password: payload.password,
  });

  if (error) {
    const lower = error.message.toLowerCase();
    const friendly =
      lower.includes('invalid login credentials')
        ? 'Incorrect password or account not registered yet.'
        : lower.includes('email not confirmed')
          ? 'Please confirm your email link first, then try signing in again.'
          : error.message;
    return {
      ok: false,
      message: friendly,
    };
  }

  const metaBatch = typeof data.user?.user_metadata?.batch_year === 'string'
    ? data.user.user_metadata.batch_year.trim()
    : '';
  if (data.session?.user?.id && metaBatch) {
    await supabase
      .from('profiles')
      .update({ year: metaBatch })
      .eq('id', data.session.user.id)
      .eq('year', '');
  }

  syncSessionFlag(data.session);
  const redirectTo = await resolvePostAuthDestination(supabase, data.user?.id);
  return {
    ok: true,
    redirectTo,
    message:
      redirectTo === '/admin'
        ? 'Access confirmed. Opening Admin Studio…'
        : 'Access confirmed. Opening your workspace…',
  };
}

export async function sendPasswordReset(email: string): Promise<ClayAuthResult> {
  const normalizedEmail = email.trim().normalize('NFKC');
  if (hasExplicitMockParam() || !hasSupabaseConfig()) {
    return mockForgotPassword(normalizedEmail);
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, message: 'Auth client unavailable. Check configuration.' };
  }

  // On Web, open /reset-password on current origin; inside Capacitor APK, open com.etc.mvgr://reset-password
  const redirectTo = isNativeApp()
    ? 'com.etc.mvgr://reset-password'
    : typeof window !== 'undefined'
      ? `${window.location.origin}/reset-password`
      : undefined;

  const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, { redirectTo });

  if (error) {
    const lower = error.message.toLowerCase();
    const rateLimited = lower.includes('rate limit') || lower.includes('too many');
    return {
      ok: false,
      message: rateLimited
        ? 'Too many reset emails sent recently. Wait a little while before requesting another link.'
        : error.message || "Couldn't send reset link right now.",
    };
  }

  return {
    ok: true,
    message: `If an account exists for ${normalizedEmail}, an encrypted reset link has been sent.`,
  };
}

export async function signInWithGoogle(): Promise<ClayAuthResult> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, message: 'Supabase is not configured yet.' };
  }

  if (typeof window !== 'undefined') {
    const requestedNext = resolveSafeNextPath(new URLSearchParams(window.location.search).get('next'));
    try {
      if (requestedNext) sessionStorage.setItem(OAUTH_NEXT_STORAGE_KEY, requestedNext);
      else sessionStorage.removeItem(OAUTH_NEXT_STORAGE_KEY);
    } catch {
      // ignore storage restriction
    }
  }

  const nativeApk = isNativeApp();
  // Web returns to the same auth page; Capacitor APK uses Chrome Custom Tab + custom scheme deep link
  const redirectTo = nativeApk
    ? 'com.etc.mvgr://auth/callback'
    : typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?oauth=callback`
      : undefined;

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      skipBrowserRedirect: nativeApk,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });

  if (error) {
    const lower = error.message.toLowerCase();
    const friendly = lower.includes('provider is not enabled')
      ? 'Google Sign-In is not enabled in Supabase Auth providers yet.'
      : error.message;
    return {
      ok: false,
      message: friendly,
    };
  }

  if (nativeApk && data?.url) {
    await Browser.open({ url: data.url });
  }

  return { ok: true, message: 'Redirecting to Google…' };
}

/**
 * Inspects URL after returning from Google OAuth (`?oauth=callback`).
 * Exchanges PKCE code / session automatically via supabase-js and returns user info
 * so ClayAuthStage can run the verified tear -> flip -> stamp animation before redirecting.
 */
export async function checkOAuthCallback(): Promise<OAuthCallbackStatus> {
  if (typeof window === 'undefined') {
    return { isCallback: false, ok: false };
  }

  const params = new URLSearchParams(window.location.search);
  // Never treat password recovery callbacks as OAuth logins
  if (params.get('type') === 'recovery' || window.location.pathname.includes('reset-password')) {
    return { isCallback: false, ok: false };
  }

  const isCallback = params.get('oauth') === 'callback' || params.has('code') || params.has('error_description');
  if (!isCallback) {
    return { isCallback: false, ok: false };
  }

  const errDesc = params.get('error_description') || params.get('error');
  if (errDesc) {
    return {
      isCallback: true,
      ok: false,
      errorMessage: errDesc.replace(/\+/g, ' '),
    };
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    return {
      isCallback: true,
      ok: false,
      errorMessage: 'Auth client unavailable after Google redirect.',
    };
  }

  // Wait briefly for PKCE code exchange / URL session parsing to settle
  let session = (await supabase.auth.getSession()).data.session;
  if (!session && params.has('code')) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(params.get('code')!);
    if (error) {
      return {
        isCallback: true,
        ok: false,
        errorMessage: error.message || 'Google sign-in could not be verified.',
      };
    }
    session = data.session;
  }

  if (!session?.user) {
    return {
      isCallback: true,
      ok: false,
      errorMessage: 'Google sign-in was cancelled or did not complete.',
    };
  }

  syncSessionFlag(session);
  const fullName =
    (session.user.user_metadata?.full_name as string | undefined) ||
    (session.user.user_metadata?.name as string | undefined) ||
    session.user.email?.split('@')[0] ||
    'Member';

  const redirectTo = await resolvePostAuthDestination(supabase, session.user.id);
  return {
    isCallback: true,
    ok: true,
    name: fullName,
    email: session.user.email ?? '',
    redirectTo,
  };
}

export async function verifyRecoveryAccess(): Promise<RecoveryVerificationStatus> {
  verifiedRecoveryProof = false;
  if (typeof window === 'undefined') {
    return { ok: false, errorMessage: 'Recovery verification requires a browser session.' };
  }

  const params = new URLSearchParams(window.location.search);
  const hashRaw = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
  const hashParams = new URLSearchParams(hashRaw);

  const errDesc =
    params.get('error_description') ||
    params.get('error') ||
    hashParams.get('error_description') ||
    hashParams.get('error');

  const code = params.get('code');
  const tokenHash = params.get('token_hash');
  const queryType = params.get('type');
  const hashType = hashParams.get('type');
  const hashAccessToken = hashParams.get('access_token');
  const hashRefreshToken = hashParams.get('refresh_token');
  const hasRecoveryTokenInUrl =
    Boolean(tokenHash && queryType === 'recovery') ||
    hashType === 'recovery' ||
    Boolean(code && queryType !== 'oauth');

  // Support explicit mock mode ONLY when ?mock=1 + ?mockRecovery=1 are both passed in dev tests
  if (hasExplicitMockParam() && params.get('mockRecovery') === '1') {
    window.history.replaceState({}, '', window.location.pathname);
    verifiedRecoveryProof = true;
    return { ok: true, maskedEmail: maskEmail('ada@mvgrce.edu.in') };
  }

  // Initialize client before scrubbing URL so detectSessionInUrl can read hash tokens if needed
  const supabase = getSupabaseClient();

  // Always scrub tokens/errors from URL bar immediately so nothing leaks in history or Referer headers
  if (window.location.search || window.location.hash) {
    window.history.replaceState({}, '', window.location.pathname);
  }

  if (errDesc) {
    clearRecoverySessionProof();
    const normalizedErr = errDesc.replace(/\+/g, ' ');
    const lowerErr = normalizedErr.toLowerCase();
    const isPkce = lowerErr.includes('code verifier') || lowerErr.includes('pkce');
    const isExpired = lowerErr.includes('invalid') || lowerErr.includes('expired');
    return {
      ok: false,
      errorMessage: isPkce
        ? 'This reset link was opened in a different browser or app than where it was requested. Request a fresh link here and open it in this browser.'
        : isExpired
          ? 'This reset link has expired or was already opened (some mail apps pre-scan links). Request a new link below.'
          : normalizedErr,
    };
  }

  if (!supabase) {
    clearRecoverySessionProof();
    return {
      ok: false,
      errorMessage: 'This recovery link is missing, expired, or invalid.',
    };
  }

  let recoveryEventFired = false;
  const { data: listener } = supabase.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
      recoveryEventFired = true;
    }
  });

  try {
    let session: Session | null = null;
    let verifiedViaUrlToken = false;

    if (tokenHash && queryType === 'recovery') {
      const { data, error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: 'recovery',
      });
      if (error || !data.session) {
        clearRecoverySessionProof();
        return {
          ok: false,
          errorMessage: error?.message || 'Recovery token expired or already used. Request a new link.',
        };
      }
      session = data.session;
      verifiedViaUrlToken = true;
    } else if (hashAccessToken && hashRefreshToken && hashType === 'recovery') {
      const { data, error } = await supabase.auth.setSession({
        access_token: hashAccessToken,
        refresh_token: hashRefreshToken,
      });
      if (error || !data.session) {
        clearRecoverySessionProof();
        return {
          ok: false,
          errorMessage: error?.message || 'Recovery link expired or already used. Request a new link.',
        };
      }
      session = data.session;
      verifiedViaUrlToken = true;
    } else if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error || !data.session) {
        clearRecoverySessionProof();
        const msg = error?.message ?? '';
        const isPkceMismatch =
          msg.toLowerCase().includes('code verifier') || msg.toLowerCase().includes('pkce');
        return {
          ok: false,
          errorMessage: isPkceMismatch
            ? 'This reset link was opened in a different browser or app than where it was requested. Request a fresh link here and open it in this browser.'
            : msg || 'Recovery link expired or already used. Request a new link.',
        };
      }
      session = data.session;
      verifiedViaUrlToken = true;
    } else if (hasRecoveryTokenInUrl) {
      await new Promise<void>((r) => setTimeout(r, 150));
      session = (await supabase.auth.getSession()).data.session;
      verifiedViaUrlToken = Boolean(session?.user);
    } else {
      // On page refresh after URL scrub, accept an active Supabase session backed by
      // either a live recovery/otp AMR claim or the same-tab recovery proof.
      session = (await supabase.auth.getSession()).data.session;
      const validProof =
        Boolean(session?.user) &&
        (recoveryEventFired ||
          hasRecoveryAmrClaim(session?.access_token) ||
          readRecoverySessionProof(session?.user?.id));
      if (!validProof) {
        clearRecoverySessionProof();
        return {
          ok: false,
          errorMessage: 'Encrypted recovery token required. Open the link from your reset email or request a new one.',
        };
      }
    }

    const authorized =
      Boolean(session?.user) &&
      (verifiedViaUrlToken ||
        recoveryEventFired ||
        hasRecoveryAmrClaim(session?.access_token) ||
        readRecoverySessionProof(session?.user?.id));

    if (!authorized || !session?.user) {
      clearRecoverySessionProof();
      return {
        ok: false,
        errorMessage: 'Session is not authorized for password recovery. Request a fresh reset link.',
      };
    }

    writeRecoverySessionProof(session.user.id);
    verifiedRecoveryProof = true;
    return {
      ok: true,
      maskedEmail: maskEmail(session.user.email),
    };
  } finally {
    listener.subscription.unsubscribe();
  }
}

export async function updateRecoveredPassword(newPassword: string): Promise<ClayAuthResult> {
  const strength = evaluatePasswordStrength(newPassword);
  if (!strength.valid) {
    return {
      ok: false,
      message: 'Use at least 10 characters with uppercase, lowercase, and numbers or symbols.',
    };
  }

  if (!verifiedRecoveryProof) {
    return {
      ok: false,
      message: 'Recovery session expired or unverified. Request a new reset link.',
    };
  }

  if (hasExplicitMockParam() || !hasSupabaseConfig()) {
    verifiedRecoveryProof = false;
    return {
      ok: true,
      redirectTo: '/login',
      message: 'Password updated. Sign in with your new password.',
    };
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, message: 'Auth client unavailable.' };
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    return {
      ok: false,
      message: error.message || 'Unable to update password. Request a fresh link.',
    };
  }

  verifiedRecoveryProof = false;
  clearRecoverySessionProof();
  syncSessionFlag(null);
  // Revoke all active refresh/access sessions across devices after a password reset
  await supabase.auth.signOut({ scope: 'global' });

  return {
    ok: true,
    redirectTo: '/login',
    message: 'Password updated cleanly. Sign in with your new password.',
  };
}

export async function signOutUser(): Promise<void> {
  verifiedRecoveryProof = false;
  clearRecoverySessionProof();
  const supabase = getSupabaseClient();
  syncSessionFlag(null);
  if (supabase) {
    await supabase.auth.signOut();
  }
}
