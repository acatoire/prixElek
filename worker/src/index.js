/**
 * worker/src/index.js
 *
 * Production counterpart of the Vite dev-server proxy (see vite.config.ts).
 * Exposes the same two routes so the app only needs a base URL:
 *
 *   GET /proxy/materielelectrique/<page>      → https://www.materielelectrique.com/<page>
 *   GET /api/bricodepot-page?path=p/…        → https://www.bricodepot.fr/p/…
 *
 *   GET /api/session                          → { email } of the signed-in user
 *
 * Only these two hosts are reachable, and only from the origins listed in
 * ALLOWED_ORIGINS, so the worker cannot be used as a general-purpose proxy.
 * When GOOGLE_CLIENT_ID is set, every route also requires a Google sign-in
 * whose e-mail is listed in ALLOWED_EMAILS (see auth.js).
 */

import { authenticate } from './auth.js';

const MATERIELELECTRIQUE_PREFIX = '/proxy/materielelectrique';
const BRICODEPOT_ROUTE = '/api/bricodepot-page';
const SESSION_ROUTE = '/api/session';
const BRICODEPOT_COOKIES_HEADER = 'X-Bricodepot-Cookies';

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:148.0) Gecko/20100101 Firefox/148.0',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'fr,fr-FR;q=0.9,en-US;q=0.8,en;q=0.7',
  'Upgrade-Insecure-Requests': '1',
};

/** Resolves the upstream URL and headers for a request, or null when the route is unknown. */
function resolveUpstream(url, request) {
  if (url.pathname.startsWith(`${MATERIELELECTRIQUE_PREFIX}/`)) {
    const page = url.pathname.slice(MATERIELELECTRIQUE_PREFIX.length);
    return {
      target: `https://www.materielelectrique.com${page}${url.search}`,
      headers: BROWSER_HEADERS,
    };
  }

  if (url.pathname === BRICODEPOT_ROUTE) {
    const path = url.searchParams.get('path') ?? '';
    // Product pages: /p/<barcode>/<slug> (current) or /catalogue/… (legacy).
    if (!/^(p|catalogue)\/[\w./-]+$/.test(path) || path.includes('..')) {
      return { error: 'invalid path' };
    }
    const cookies = request.headers.get(BRICODEPOT_COOKIES_HEADER);
    return {
      target: `https://www.bricodepot.fr/${path}`,
      headers: cookies ? { ...BROWSER_HEADERS, Cookie: cookies } : BROWSER_HEADERS,
    };
  }

  return null;
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') ?? '';
    const allowed = (env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
    if (!allowed.includes(origin)) return json({ error: 'origin not allowed' }, 403, {});

    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': `Accept, Accept-Language, Authorization, User-Agent, ${BRICODEPOT_COOKIES_HEADER}`,
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'GET') return json({ error: 'method not allowed' }, 405, cors);

    const auth = await authenticate(request, env);
    if (!auth.ok) return json({ error: auth.error }, auth.status, cors);

    const url = new URL(request.url);
    if (url.pathname === SESSION_ROUTE) return json({ email: auth.email }, 200, cors);

    const upstream = resolveUpstream(url, request);
    if (!upstream) return json({ error: 'not found' }, 404, cors);
    if (upstream.error) return json({ error: upstream.error }, 400, cors);

    let response;
    try {
      response = await fetch(upstream.target, { headers: upstream.headers, redirect: 'follow' });
    } catch (err) {
      return json({ error: String(err) }, 502, cors);
    }

    return new Response(response.body, {
      status: response.status,
      headers: { ...cors, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  },
};
