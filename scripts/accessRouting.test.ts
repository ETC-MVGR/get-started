import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getRoleHomeRoute,
  hasValidLocalSupabaseToken,
  isRouteAllowedForRole,
  resolveStrictDestination,
  sanitizeNextPath,
} from '../src/lib/auth/accessRouting';

test('getRoleHomeRoute maps admin, mentor, and candidate strictly', () => {
  assert.equal(getRoleHomeRoute('admin'), '/admin');
  assert.equal(getRoleHomeRoute('mentor'), '/workflows#mentor-workbench');
  assert.equal(getRoleHomeRoute('candidate'), '/events');
  assert.equal(getRoleHomeRoute(null), '/events');
});

test('isRouteAllowedForRole enforces admin and mentor boundaries', () => {
  assert.equal(isRouteAllowedForRole('/admin', 'candidate'), false);
  assert.equal(isRouteAllowedForRole('/admin/', 'mentor'), true);
  assert.equal(isRouteAllowedForRole('/admin/events', 'mentor'), false);
  assert.equal(isRouteAllowedForRole('/admin/events', 'admin'), true);
  assert.equal(isRouteAllowedForRole('/events', 'candidate'), true);
});

test('sanitizeNextPath blocks open redirects, auth loops, and unauthorized role targets', () => {
  assert.equal(sanitizeNextPath('https://evil.com', 'admin'), null);
  assert.equal(sanitizeNextPath('//evil.com/admin', 'admin'), null);
  assert.equal(sanitizeNextPath('/\\evil', 'admin'), null);
  assert.equal(sanitizeNextPath('/login', 'candidate'), null);
  assert.equal(sanitizeNextPath('/admin', 'candidate'), null);
  assert.equal(sanitizeNextPath('/admin/events', 'mentor'), null);
  assert.equal(sanitizeNextPath('/admin/events', 'admin'), '/admin/events');
  assert.equal(sanitizeNextPath('/workflows#step-2', 'candidate'), '/workflows#step-2');
});

test('resolveStrictDestination falls back to role home when next is disallowed', () => {
  assert.equal(resolveStrictDestination('candidate', '/admin'), '/events');
  assert.equal(resolveStrictDestination('mentor', '/admin/events'), '/workflows#mentor-workbench');
  assert.equal(resolveStrictDestination('admin', '/admin/events'), '/admin/events');
});

test('hasValidLocalSupabaseToken rejects expired or missing tokens', () => {
  const now = 1_700_000_000_000;
  const makeStorage = (entries: Record<string, string>) => {
    const keys = Object.keys(entries);
    return {
      get length() {
        return keys.length;
      },
      key(i: number) {
        return keys[i] ?? null;
      },
      getItem(k: string) {
        return entries[k] ?? null;
      },
    };
  };

  const expired = makeStorage({
    'sb-demo-auth-token': JSON.stringify({ access_token: 'abc', expires_at: 1_699_999_999 }),
  });
  assert.equal(hasValidLocalSupabaseToken(expired, now), false);

  const valid = makeStorage({
    'sb-demo-auth-token': JSON.stringify({ access_token: 'abc', expires_at: 1_700_000_600 }),
  });
  assert.equal(hasValidLocalSupabaseToken(valid, now), true);
});
