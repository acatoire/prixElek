// @vitest-environment node
/**
 * worker/src/index.test.js
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import worker from './index.js';

const ENV = { ALLOWED_ORIGINS: 'https://site.example, https://other.example' };
const ORIGIN = 'https://site.example';

function call(path, init = {}) {
  const headers = { Origin: ORIGIN, ...(init.headers ?? {}) };
  return worker.fetch(new Request(`https://proxy.example${path}`, { ...init, headers }), ENV);
}

function mockUpstream(body = '<html>ok</html>', status = 200) {
  const spy = vi.fn(async () => new Response(body, { status }));
  vi.stubGlobal('fetch', spy);
  return spy;
}

afterEach(() => vi.unstubAllGlobals());

describe('prixelek proxy worker', () => {
  it('rejects requests from an origin that is not allowed', async () => {
    const spy = mockUpstream();
    const res = await call('/proxy/materielelectrique/x-p-1.html', {
      headers: { Origin: 'https://evil.example' },
    });
    expect(res.status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });

  it('answers the CORS preflight for the cookies header', async () => {
    const res = await call('/api/bricodepot-page?path=catalogue/x', { method: 'OPTIONS' });
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('X-Bricodepot-Cookies');
  });

  it('forwards materielelectrique pages with path and query', async () => {
    const spy = mockUpstream('<html>me</html>');
    const res = await call('/proxy/materielelectrique/prise-p-1.html?x=1');
    expect(spy.mock.calls[0][0]).toBe('https://www.materielelectrique.com/prise-p-1.html?x=1');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('<html>me</html>');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
  });

  it('forwards bricodepot pages and turns the custom header into Cookie', async () => {
    const spy = mockUpstream();
    await call('/api/bricodepot-page?path=catalogue%2Fcable%2Fprod1', {
      headers: { 'X-Bricodepot-Cookies': 'JSESSIONID=abc' },
    });
    const [target, init] = spy.mock.calls[0];
    expect(target).toBe('https://www.bricodepot.fr/catalogue/cable/prod1');
    expect(init.headers.Cookie).toBe('JSESSIONID=abc');
  });

  it('sends no Cookie header when none was pasted', async () => {
    const spy = mockUpstream();
    await call('/api/bricodepot-page?path=catalogue/x');
    expect(spy.mock.calls[0][1].headers.Cookie).toBeUndefined();
  });

  it('forwards the current /p/<barcode>/<slug> product pages', async () => {
    const spy = mockUpstream();
    await call('/api/bricodepot-page?path=p%2F3427500884041%2Fcable-r2v');
    expect(String(spy.mock.calls[0][0])).toBe(
      'https://www.bricodepot.fr/p/3427500884041/cable-r2v'
    );
  });

  it.each(['p/../account', 'search?q=x', 'p/1/x y'])('refuses bricodepot path %s', async (path) => {
    const spy = mockUpstream();
    const res = await call(`/api/bricodepot-page?path=${encodeURIComponent(path)}`);
    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('refuses bricodepot paths outside catalogue/', async () => {
    const spy = mockUpstream();
    const res = await call('/api/bricodepot-page?path=%2F%2Fevil.example%2Fx');
    expect(res.status).toBe(400);
    expect(spy).not.toHaveBeenCalled();
  });

  it('passes the upstream status through (403, 404…)', async () => {
    mockUpstream('blocked', 403);
    expect((await call('/proxy/materielelectrique/x.html')).status).toBe(403);
  });

  it('returns 404 for unknown routes and 405 for non-GET methods', async () => {
    mockUpstream();
    expect((await call('/anything')).status).toBe(404);
    expect((await call('/proxy/materielelectrique/x.html', { method: 'POST' })).status).toBe(405);
  });

  it('returns 502 when the upstream fetch fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('boom');
      })
    );
    expect((await call('/proxy/materielelectrique/x.html')).status).toBe(502);
  });
});
