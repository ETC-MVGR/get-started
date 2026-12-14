export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  year?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthResult {
  ok: boolean;
  redirectTo?: string;
  message?: string;
}

export interface MockAuthConfig {
  mode: 'success' | 'fail';
  delayMs: number;
}

declare global {
  interface Window {
    __clayRegisterMock?: Partial<MockAuthConfig>;
  }
}

export function resolveMockConfig(): MockAuthConfig {
  let mode: 'success' | 'fail' = 'success';
  let delayMs = 1100;

  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const paramMode = params.get('mock');
    const paramDelay = params.get('delay');

    if (paramMode === 'fail' || paramMode === 'success') {
      mode = paramMode;
    }
    if (paramDelay && Number.isFinite(Number(paramDelay))) {
      delayMs = Math.max(0, Math.min(12000, Number(paramDelay)));
    }

    if (window.__clayRegisterMock?.mode) {
      mode = window.__clayRegisterMock.mode;
    }
    if (typeof window.__clayRegisterMock?.delayMs === 'number') {
      delayMs = Math.max(0, window.__clayRegisterMock.delayMs);
    }
  }

  return { mode, delayMs };
}

function shouldMockFail(email: string, cfg: MockAuthConfig): boolean {
  const emailLower = email.trim().toLowerCase();
  return cfg.mode === 'fail' || emailLower.startsWith('fail@') || emailLower.includes('+fail@');
}

export async function mockRegister(
  payload: RegisterPayload,
  override?: Partial<MockAuthConfig>,
): Promise<AuthResult> {
  const cfg = { ...resolveMockConfig(), ...override };
  await new Promise<void>((resolve) => setTimeout(resolve, cfg.delayMs));

  if (shouldMockFail(payload.email, cfg)) {
    return {
      ok: false,
      message: "Couldn't file that, try again",
    };
  }

  return {
    ok: true,
    redirectTo: '/events',
    message: `Filed in! Welcome, ${payload.name.trim()}.`,
  };
}

export async function mockLogin(
  payload: LoginPayload,
  override?: Partial<MockAuthConfig>,
): Promise<AuthResult> {
  const cfg = { ...resolveMockConfig(), ...override };
  await new Promise<void>((resolve) => setTimeout(resolve, cfg.delayMs));

  if (shouldMockFail(payload.email, cfg)) {
    return {
      ok: false,
      message: "We couldn't find a sheet matching that email and password.",
    };
  }

  return {
    ok: true,
    redirectTo: '/events',
    message: 'Access confirmed. Opening your workspace…',
  };
}

export async function mockForgotPassword(
  email: string,
  override?: Partial<MockAuthConfig>,
): Promise<AuthResult> {
  const cfg = { ...resolveMockConfig(), ...override };
  await new Promise<void>((resolve) => setTimeout(resolve, Math.min(cfg.delayMs, 700)));

  if (shouldMockFail(email, cfg)) {
    return {
      ok: false,
      message: "We couldn't send a reset sheet to that address.",
    };
  }

  return {
    ok: true,
    message: `Reset link sent to ${email.trim()}. Check your inbox.`,
  };
}
