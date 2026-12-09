/**
 * src/services/authToken.ts
 *
 * Holds the Google ID token for the current browser tab.
 * Kept in sessionStorage: it survives a page reload but not closing the tab,
 * and Google tokens expire after about one hour anyway.
 */

const STORAGE_KEY = 'prixelek_google_token';

/** Expiry time of a JWT in ms since epoch, or null when it cannot be read. */
export function tokenExpiryMs(token: string): number | null {
  try {
    const segment = (token.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
    const exp = (JSON.parse(atob(segment)) as { exp?: unknown }).exp;
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  if (typeof sessionStorage === 'undefined') return; // Node CLI tools
  if (token) sessionStorage.setItem(STORAGE_KEY, token);
  else sessionStorage.removeItem(STORAGE_KEY);
}

/** Returns the stored token, or null when absent or expired. */
export function getAuthToken(): string | null {
  if (typeof sessionStorage === 'undefined') return null; // Node CLI tools
  const token = sessionStorage.getItem(STORAGE_KEY);
  if (!token) return null;
  const expiry = tokenExpiryMs(token);
  if (expiry === null || expiry <= Date.now()) {
    setAuthToken(null);
    return null;
  }
  return token;
}

/** Authorization header for proxy requests — empty when not signed in. */
export function authHeaders(): Record<string, string> {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
