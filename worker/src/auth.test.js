// @vitest-environment node
/**
 * worker/src/auth.test.js
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import worker from './index.js';
import { parseAllowedEmails, resetCertsCache, verifyGoogleToken } from './auth.js';

const CLIENT_ID = 'client-123.apps.googleusercontent.com';
const ORIGIN = 'https://site.example';
const ENV = {
  ALLOWED_ORIGINS: ORIGIN,
  GOOGLE_CLIENT_ID: CLIENT_ID,
  ALLOWED_EMAILS: 'Alice@Example.com, bob@example.com',
};

const b64url = (bytes) => Buffer.from(bytes).toString('base64url');
const encode = (obj) => b64url(new TextEncoder().encode(JSON.stringify(obj)));

let googleKey; // key pair standing in for Google's
let otherKey; // attacker's key pair
let googleJwk;

async function makeKeyPair() {
  return crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );
}

async function makeToken(claims = {}, { key = googleKey, header = {} } = {}) {
  const h = encode({ alg: 'RS256', kid: 'key-1', typ: 'JWT', ...header });
  const p = encode({
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    exp: Math.floor(Date.now() / 1000) + 3600,
    email: 'alice@example.com',
    email_verified: true,
    ...claims,
  });
  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key.privateKey,
    new TextEncoder().encode(`${h}.${p}`)
  );
  return `${h}.${p}.${b64url(new Uint8Array(sig))}`;
}

/** Mocks fetch: Google certs endpoint returns our key, anything else is an upstream page. */
function mockFetch({ certsStatus = 200 } = {}) {
  const spy = vi.fn(async (url) =>
    String(url).includes('googleapis.com')
      ? new Response(JSON.stringify({ keys: [googleJwk] }), { status: certsStatus })
      : new Response('<html>page</html>')
  );
  vi.stubGlobal('fetch', spy);
  return spy;
}

function call(path, token) {
  const headers = { Origin: ORIGIN };
  if (token) headers.Authorization = `Bearer ${token}`;
  return worker.fetch(new Request(`https://proxy.example${path}`, { headers }), ENV);
}

beforeAll(async () => {
  googleKey = await makeKeyPair();
  otherKey = await makeKeyPair();
  googleJwk = { ...(await crypto.subtle.exportKey('jwk', googleKey.publicKey)), kid: 'key-1' };
});
beforeEach(() => resetCertsCache());
afterEach(() => vi.unstubAllGlobals());

describe('parseAllowedEmails', () => {
  it('splits on commas, spaces and newlines, lower-cases, ignores blanks', () => {
    expect(parseAllowedEmails(' A@x.fr,\nb@x.fr ; c@x.fr ')).toEqual([
      'a@x.fr',
      'b@x.fr',
      'c@x.fr',
    ]);
    expect(parseAllowedEmails(undefined)).toEqual([]);
  });
});

describe('verifyGoogleToken', () => {
  it('returns the e-mail of a valid token', async () => {
    mockFetch();
    expect(await verifyGoogleToken(await makeToken(), CLIENT_ID)).toBe('alice@example.com');
  });

  it('rejects malformed tokens without calling Google', async () => {
    const spy = mockFetch();
    expect(await verifyGoogleToken('', CLIENT_ID)).toBeNull();
    expect(await verifyGoogleToken('a.b', CLIENT_ID)).toBeNull();
    expect(await verifyGoogleToken('!!.!!.!!', CLIENT_ID)).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });

  it('rejects a token signed by another key', async () => {
    mockFetch();
    expect(await verifyGoogleToken(await makeToken({}, { key: otherKey }), CLIENT_ID)).toBeNull();
  });

  it('rejects a non-RS256 algorithm and an unknown key id', async () => {
    mockFetch();
    const none = await makeToken({}, { header: { alg: 'none' } });
    const unknownKid = await makeToken({}, { header: { kid: 'nope' } });
    expect(await verifyGoogleToken(none, CLIENT_ID)).toBeNull();
    expect(await verifyGoogleToken(unknownKid, CLIENT_ID)).toBeNull();
  });

  it.each([
    ['another application', { aud: 'someone-else' }],
    ['another issuer', { iss: 'https://evil.example' }],
    ['expired', { exp: Math.floor(Date.now() / 1000) - 10 }],
    ['unverified e-mail', { email_verified: false }],
  ])('rejects a token for %s', async (_label, claims) => {
    mockFetch();
    expect(await verifyGoogleToken(await makeToken(claims), CLIENT_ID)).toBeNull();
  });

  it('caches Google keys between verifications', async () => {
    const spy = mockFetch();
    await verifyGoogleToken(await makeToken(), CLIENT_ID);
    await verifyGoogleToken(await makeToken(), CLIENT_ID);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('worker with Google sign-in enabled', () => {
  it('returns 401 without a token and does not reach the supplier', async () => {
    const spy = mockFetch();
    const res = await call('/proxy/materielelectrique/x.html');
    expect(res.status).toBe(401);
    expect(spy).not.toHaveBeenCalled();
    // The browser must be able to read the error: CORS headers are present
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
  });

  it('returns 403 for a Google account that is not on the list', async () => {
    mockFetch();
    const res = await call('/api/session', await makeToken({ email: 'mallory@example.com' }));
    expect(res.status).toBe(403);
  });

  it('accepts a listed e-mail regardless of case and proxies the page', async () => {
    mockFetch();
    const token = await makeToken({ email: 'ALICE@example.com' });
    const session = await call('/api/session', token);
    expect(session.status).toBe(200);
    expect(await session.json()).toEqual({ email: 'alice@example.com' });
    const page = await call('/proxy/materielelectrique/x.html', token);
    expect(await page.text()).toBe('<html>page</html>');
  });

  it('returns 502 when Google keys cannot be fetched', async () => {
    mockFetch({ certsStatus: 500 });
    expect((await call('/api/session', await makeToken())).status).toBe(502);
  });

  it('allows the Authorization header in the CORS preflight', async () => {
    const res = await worker.fetch(
      new Request('https://proxy.example/api/session', {
        method: 'OPTIONS',
        headers: { Origin: ORIGIN },
      }),
      ENV
    );
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
  });

  it('reports a null e-mail on /api/session when sign-in is disabled', async () => {
    const res = await worker.fetch(
      new Request('https://proxy.example/api/session', { headers: { Origin: ORIGIN } }),
      { ALLOWED_ORIGINS: ORIGIN }
    );
    expect(await res.json()).toEqual({ email: null });
  });
});
