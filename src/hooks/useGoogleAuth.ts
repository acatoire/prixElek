/**
 * src/hooks/useGoogleAuth.ts
 *
 * Sign-in state for the Google login gate.
 *
 * The proxy is the authority: after Google returns an ID token we ask
 * <proxy>/api/session whether this account is on the allowed list.
 */

import { useState, useCallback, useEffect } from 'react';
import { PROXY_BASE_URL } from '@/config/proxy';
import { getAuthToken, setAuthToken, tokenExpiryMs } from '@/services/authToken';

export type AuthStatus =
  | 'signedOut' // no valid Google token
  | 'checking' // asking the proxy whether the account is allowed
  | 'allowed'
  | 'denied' // signed in with Google, but e-mail not on the list
  | 'error'; // proxy unreachable

export interface UseGoogleAuthReturn {
  status: AuthStatus;
  /** E-mail of the signed-in account once allowed */
  email: string | null;
  /** Call with the credential (ID token) returned by Google */
  signIn: (credential: string) => Promise<void>;
  signOut: () => void;
}

type SessionResult =
  { status: 'allowed'; email: string | null } | { status: 'denied' | 'signedOut' | 'error' };

/** Asks the proxy whether this Google account may use the app. */
async function checkSession(credential: string): Promise<SessionResult> {
  try {
    const res = await fetch(`${PROXY_BASE_URL}/api/session`, {
      headers: { Authorization: `Bearer ${credential}` },
    });
    if (res.status === 403) return { status: 'denied' };
    if (res.status === 401) return { status: 'signedOut' };
    if (!res.ok) return { status: 'error' };
    const body = (await res.json()) as { email?: string | null };
    return { status: 'allowed', email: body.email ?? null };
  } catch {
    return { status: 'error' };
  }
}

export function useGoogleAuth(): UseGoogleAuthReturn {
  // Read once: a token left from before a reload is re-checked on mount
  const [initialToken] = useState(() => getAuthToken());
  const [status, setStatus] = useState<AuthStatus>(initialToken ? 'checking' : 'signedOut');
  const [email, setEmail] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);

  /** Stores the outcome of a session check. The token is kept only when allowed. */
  const applyResult = useCallback((credential: string, result: SessionResult) => {
    const allowed = result.status === 'allowed';
    setAuthToken(allowed ? credential : null);
    setEmail(allowed ? result.email : null);
    setExpiresAt(allowed ? tokenExpiryMs(credential) : null);
    setStatus(result.status);
  }, []);

  const signOut = useCallback(() => {
    setAuthToken(null);
    setEmail(null);
    setExpiresAt(null);
    setStatus('signedOut');
  }, []);

  const signIn = useCallback(
    async (credential: string) => {
      setStatus('checking');
      applyResult(credential, await checkSession(credential));
    },
    [applyResult]
  );

  // Re-validate a token that survived a page reload
  useEffect(() => {
    if (!initialToken) return;
    let cancelled = false;
    void checkSession(initialToken).then((result) => {
      if (!cancelled) applyResult(initialToken, result);
    });
    return () => {
      cancelled = true;
    };
  }, [initialToken, applyResult]);

  // Google tokens last about an hour: return to the sign-in screen when it expires
  useEffect(() => {
    if (expiresAt === null) return;
    const id = setTimeout(signOut, Math.max(0, expiresAt - Date.now()));
    return () => clearTimeout(id);
  }, [expiresAt, signOut]);

  return { status, email, signIn, signOut };
}
