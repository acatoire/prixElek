/**
 * worker/src/auth.js
 *
 * Google sign-in check for the proxy.
 *
 * The app obtains a Google ID token (a JWT signed by Google) with the "Sign in
 * with Google" button and sends it as `Authorization: Bearer <token>`.
 * We verify the signature against Google's public keys, check that the token
 * was issued for our client ID and is not expired, then look the e-mail up in
 * the ALLOWED_EMAILS list.
 */

const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const CERTS_TTL_MS = 60 * 60 * 1000;

let certsCache = { keys: [], fetchedAt: 0 };

/** Test hook: forget the cached Google keys. */
export function resetCertsCache() {
  certsCache = { keys: [], fetchedAt: 0 };
}

function base64UrlToBytes(segment) {
  const b64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

function decodeJson(segment) {
  return JSON.parse(new TextDecoder().decode(base64UrlToBytes(segment)));
}

async function getGoogleKey(kid) {
  const cached = certsCache.keys.find((k) => k.kid === kid);
  if (cached && Date.now() - certsCache.fetchedAt < CERTS_TTL_MS) return cached;
  // Unknown kid or stale cache: Google rotates its keys, so fetch again
  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) throw new Error(`Google certs: HTTP ${res.status}`);
  certsCache = { keys: (await res.json()).keys ?? [], fetchedAt: Date.now() };
  return certsCache.keys.find((k) => k.kid === kid);
}

/** Parses the comma/space/newline separated ALLOWED_EMAILS value. */
export function parseAllowedEmails(raw) {
  return (raw ?? '')
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Verifies a Google ID token and returns its verified e-mail (lower-cased),
 * or null when the token is missing, malformed, forged, expired, or not
 * issued for this application.
 */
export async function verifyGoogleToken(token, clientId) {
  const parts = (token ?? '').split('.');
  if (parts.length !== 3) return null;

  let header;
  let payload;
  try {
    header = decodeJson(parts[0]);
    payload = decodeJson(parts[1]);
  } catch {
    return null;
  }
  if (header.alg !== 'RS256' || !header.kid) return null;

  const jwk = await getGoogleKey(header.kid);
  if (!jwk) return null;

  const key = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );
  const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    base64UrlToBytes(parts[2]),
    signed
  );
  if (!valid) return null;

  if (!GOOGLE_ISSUERS.includes(payload.iss)) return null;
  if (payload.aud !== clientId) return null;
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) return null;
  if (payload.email_verified !== true || typeof payload.email !== 'string') return null;

  return payload.email.toLowerCase();
}

/**
 * Authenticates a request.
 * Returns { ok: true, email } or { ok: false, status, error }:
 *   401 → no valid Google token, 403 → signed in but e-mail not on the list.
 * When GOOGLE_CLIENT_ID is not configured, sign-in is disabled and every
 * request passes (email is null).
 */
export async function authenticate(request, env) {
  if (!env.GOOGLE_CLIENT_ID) return { ok: true, email: null };

  const header = request.headers.get('Authorization') ?? '';
  const token = header.replace(/^Bearer\s+/i, '');
  let email;
  try {
    email = await verifyGoogleToken(token, env.GOOGLE_CLIENT_ID);
  } catch (err) {
    return { ok: false, status: 502, error: String(err) };
  }
  if (!email) return { ok: false, status: 401, error: 'sign-in required' };
  if (!parseAllowedEmails(env.ALLOWED_EMAILS).includes(email)) {
    return { ok: false, status: 403, error: 'account not allowed' };
  }
  return { ok: true, email };
}
