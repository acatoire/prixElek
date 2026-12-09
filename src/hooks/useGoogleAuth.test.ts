/**
 * src/hooks/useGoogleAuth.test.ts
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useGoogleAuth } from './useGoogleAuth';
import { getAuthToken, setAuthToken } from '@/services/authToken';

function fakeJwt(expSecondsFromNow: number): string {
  const payload = { exp: Math.floor(Date.now() / 1000) + expSecondsFromNow };
  return `h.${btoa(JSON.stringify(payload)).replace(/=/g, '')}.s`;
}

function mockSession(status: number, body: object = {}) {
  const spy = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
  globalThis.fetch = spy as unknown as typeof fetch;
  return spy;
}

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useGoogleAuth', () => {
  it('starts signed out when no token is stored', () => {
    const { result } = renderHook(() => useGoogleAuth());
    expect(result.current.status).toBe('signedOut');
    expect(result.current.email).toBeNull();
  });

  it('becomes allowed and stores the token when the proxy accepts the account', async () => {
    const spy = mockSession(200, { email: 'alice@example.com' });
    const token = fakeJwt(3600);
    const { result } = renderHook(() => useGoogleAuth());
    await act(() => result.current.signIn(token));
    expect(result.current.status).toBe('allowed');
    expect(result.current.email).toBe('alice@example.com');
    expect(getAuthToken()).toBe(token);
    expect(spy).toHaveBeenCalledWith('/api/session', {
      headers: { Authorization: `Bearer ${token}` },
    });
  });

  it('is denied and keeps no token when the e-mail is not on the list', async () => {
    mockSession(403);
    const { result } = renderHook(() => useGoogleAuth());
    await act(() => result.current.signIn(fakeJwt(3600)));
    expect(result.current.status).toBe('denied');
    expect(getAuthToken()).toBeNull();
  });

  it('goes back to signed out when the proxy rejects the token', async () => {
    mockSession(401);
    const { result } = renderHook(() => useGoogleAuth());
    await act(() => result.current.signIn(fakeJwt(3600)));
    expect(result.current.status).toBe('signedOut');
  });

  it('reports an error when the proxy fails or is unreachable', async () => {
    mockSession(500);
    const { result } = renderHook(() => useGoogleAuth());
    await act(() => result.current.signIn(fakeJwt(3600)));
    expect(result.current.status).toBe('error');

    globalThis.fetch = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    await act(() => result.current.signIn(fakeJwt(3600)));
    expect(result.current.status).toBe('error');
  });

  it('re-checks a token left from before a reload', async () => {
    mockSession(200, {});
    setAuthToken(fakeJwt(3600));
    const { result } = renderHook(() => useGoogleAuth());
    expect(result.current.status).toBe('checking');
    await waitFor(() => expect(result.current.status).toBe('allowed'));
    expect(result.current.email).toBeNull();
  });

  it('signOut clears the token', async () => {
    mockSession(200, { email: 'a@b.c' });
    const { result } = renderHook(() => useGoogleAuth());
    await act(() => result.current.signIn(fakeJwt(3600)));
    act(() => result.current.signOut());
    expect(result.current.status).toBe('signedOut');
    expect(getAuthToken()).toBeNull();
  });

  it('signs out automatically when the Google token expires', async () => {
    vi.useFakeTimers();
    mockSession(200, { email: 'a@b.c' });
    const { result } = renderHook(() => useGoogleAuth());
    await act(() => result.current.signIn(fakeJwt(60)));
    expect(result.current.status).toBe('allowed');
    act(() => {
      vi.advanceTimersByTime(61_000);
    });
    expect(result.current.status).toBe('signedOut');
  });
});
