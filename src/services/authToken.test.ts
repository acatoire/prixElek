/**
 * src/services/authToken.test.ts
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { authHeaders, getAuthToken, setAuthToken, tokenExpiryMs } from './authToken';

/** Unsigned JWT-shaped token carrying the given payload */
function fakeJwt(payload: object): string {
  const b64 = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
  return `h.${b64}.s`;
}
const inOneHour = () => Math.floor(Date.now() / 1000) + 3600;

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('tokenExpiryMs', () => {
  it('reads exp in milliseconds', () => {
    expect(tokenExpiryMs(fakeJwt({ exp: 1000 }))).toBe(1_000_000);
  });

  it('returns null for unreadable tokens or a missing exp', () => {
    expect(tokenExpiryMs('garbage')).toBeNull();
    expect(tokenExpiryMs('a.%%%.c')).toBeNull();
    expect(tokenExpiryMs(fakeJwt({ sub: 'x' }))).toBeNull();
  });
});

describe('auth token storage', () => {
  it('returns no token and no header when signed out', () => {
    expect(getAuthToken()).toBeNull();
    expect(authHeaders()).toEqual({});
  });

  it('stores a valid token and exposes it as a Bearer header', () => {
    const token = fakeJwt({ exp: inOneHour() });
    setAuthToken(token);
    expect(getAuthToken()).toBe(token);
    expect(authHeaders()).toEqual({ Authorization: `Bearer ${token}` });
  });

  it('drops an expired or unreadable token', () => {
    setAuthToken(fakeJwt({ exp: Math.floor(Date.now() / 1000) - 1 }));
    expect(getAuthToken()).toBeNull();
    expect(sessionStorage.length).toBe(0);
    setAuthToken('garbage');
    expect(getAuthToken()).toBeNull();
  });

  it('clears the token on setAuthToken(null)', () => {
    setAuthToken(fakeJwt({ exp: inOneHour() }));
    setAuthToken(null);
    expect(getAuthToken()).toBeNull();
  });

  it('is inert where sessionStorage does not exist (Node CLI tools)', () => {
    vi.stubGlobal('sessionStorage', undefined);
    expect(() => setAuthToken('x')).not.toThrow();
    expect(getAuthToken()).toBeNull();
    expect(authHeaders()).toEqual({});
  });
});
