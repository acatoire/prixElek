// @vitest-environment node
/**
 * src/adapters/bricodepot.test.ts
 *
 * Unit tests for BricodepotAdapter.
 * All HTTP calls are intercepted by MSW — no real network traffic.
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { BricodepotAdapter, type BricodepotConfig } from './bricodepot';
import { SUPPLIERS } from '@/config/suppliers';
import { FetchError } from '@/types/error';

const BRICODEPOT_VAT_RATE = SUPPLIERS.find((s) => s.id === 'bricodepot')!.vatRate;

// ── Fixtures ──────────────────────────────────────────────────────────────────

const REF = 'catalogue/cable-electrique-r2v-3g25-mm-noir-100-m/prod10739';
const PRODUCT_URL = `https://www.bricodepot.fr/${REF}`;

/** Build a minimal Bricodepot product page HTML */
function makeHtml(opts?: {
  price?: number | string | null;
  hasProduct?: boolean;
  hasOffer?: boolean;
  outOfStock?: boolean;
  dataPrice?: string | null;
}): string {
  const o = {
    price: 116.0,
    hasProduct: true,
    hasOffer: true,
    outOfStock: false,
    dataPrice: undefined as string | null | undefined,
    ...opts,
  };

  const offerBlock =
    o.hasOffer && o.price !== null
      ? `"offers": { "@type": "Offer", "price": ${JSON.stringify(o.price)}, "priceCurrency": "EUR" }`
      : '';

  const jsonLd = o.hasProduct
    ? JSON.stringify({
        '@context': 'http://schema.org',
        '@type': 'Product',
        sku: '811743',
        name: 'Câble électrique R2V 3G2,5 mm² noir - 100 m',
        ...(o.hasOffer && o.price !== null
          ? {
              offers: {
                '@type': 'Offer',
                price: o.price,
                priceCurrency: 'EUR',
              },
            }
          : {}),
      })
    : '{"@type":"BreadcrumbList"}';

  void offerBlock; // satisfied by jsonLd stringification above

  const stockClass = o.outOfStock ? 'bd-Stock--unavailable' : 'bd-Stock--available';
  const dataAttr =
    o.dataPrice !== null && o.dataPrice !== undefined
      ? `<div class="bd-Price bd-Price-no-operation" data-price="${o.dataPrice}">`
      : '';

  return `<html><head>
    <script type="application/ld+json">${jsonLd}</script>
  </head><body>
    <div class="${stockClass}"></div>
    <div class="bd-Product-price bd-Product-price-national">
      ${dataAttr}
    </div>
  </body></html>`;
}

// ── MSW server ────────────────────────────────────────────────────────────────

const server = setupServer();
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function mockPage(html: string, status = 200): void {
  server.use(http.get(PRODUCT_URL, () => HttpResponse.text(html, { status })));
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('BricodepotAdapter', () => {
  let adapter: BricodepotAdapter;

  // Fresh adapter before each test — resets throttle state so tests don't wait 10 s each
  beforeEach(() => {
    const opts: BricodepotConfig = {
      delayBetweenRequestsMs: 0,
      requestTimeoutMs: 5_000,
    };
    adapter = new BricodepotAdapter(opts);
  });

  // ── getPrice happy path ──────────────────────────────────────────────────

  it('returns correct HT price from JSON-LD numeric price', async () => {
    mockPage(makeHtml({ price: 116.0 }));
    const result = await adapter.getPrice(REF);
    const expectedHt = Math.round((116.0 / (1 + BRICODEPOT_VAT_RATE)) * 100) / 100;
    expect(result.prix_ht).toBeCloseTo(expectedHt);
    expect(result.prix_ttc).toBe(116.0);
    expect(result.stock).toBe(1);
    expect(result.unite).toBe('pièce');
    expect(result.fetchedAt).toBeTruthy();
  });

  it('parses JSON-LD price when given as a string', async () => {
    mockPage(makeHtml({ price: '116.0' }));
    const result = await adapter.getPrice(REF);
    expect(result.prix_ttc).toBe(116.0);
  });

  it('returns stock=0 when out-of-stock class is present', async () => {
    mockPage(makeHtml({ outOfStock: true }));
    const result = await adapter.getPrice(REF);
    expect(result.stock).toBe(0);
  });

  // ── Fallback: data-price attr ────────────────────────────────────────────

  it('falls back to data-price attr when JSON-LD has no offer', async () => {
    mockPage(makeHtml({ hasOffer: false, dataPrice: '116.00' }));
    const result = await adapter.getPrice(REF);
    expect(result.prix_ttc).toBe(116.0);
  });

  // ── Error cases ──────────────────────────────────────────────────────────

  it('throws PARSE_ERROR when no price found anywhere', async () => {
    mockPage(makeHtml({ hasOffer: false, dataPrice: null }));
    await expect(adapter.getPrice(REF)).rejects.toMatchObject({
      code: 'PARSE_ERROR',
    });
  });

  describe('page / reference match', () => {
    const NEW_REF = 'p/3427500884041/cable-electrique-r2v-3g2-5-mm-noir-100-m-1';
    const page = (sku: string, canonical?: string) =>
      `<html><head>${canonical ? `<link rel="canonical" href="${canonical}">` : ''}` +
      `<script type="application/ld+json">${JSON.stringify({
        '@type': 'Product',
        sku,
        gtin13: sku,
        offers: { '@type': 'Offer', price: 139 },
      })}</script></head><body></body></html>`;

    it('reads JSON-LD from script tags carrying extra attributes', () => {
      const html = page('3427500884041').replace(
        '<script type="application/ld+json">',
        '<script type="application/ld+json" data-hid="45b5646">'
      );
      expect(adapter.parseHtml(html, NEW_REF).prix_ttc).toBe(139);
    });

    it('ignores the 888888 placeholder price of discontinued products', () => {
      const html = page('3427500884041').replace('"price":139', '"price":888888');
      expect(() => adapter.parseHtml(html, NEW_REF)).toThrow(
        expect.objectContaining({ code: 'PARSE_ERROR' })
      );
    });

    it('accepts a page whose barcode is the one in the reference', () => {
      expect(adapter.parseHtml(page('3427500884041'), NEW_REF).prix_ttc).toBe(139);
    });

    it('rejects a page for another barcode instead of returning its price', () => {
      expect(() => adapter.parseHtml(page('3170230007838'), NEW_REF)).toThrow(
        expect.objectContaining({ code: 'NOT_FOUND' })
      );
    });

    it('rejects a legacy reference whose page is now another product', () => {
      const html = page('3170230007838', 'https://www.bricodepot.fr/p/3170230007838/cable-4g1-5');
      expect(() => adapter.parseHtml(html, REF)).toThrow(
        expect.objectContaining({ code: 'NOT_FOUND' })
      );
    });

    it('accepts a legacy reference whose canonical URL is unchanged', () => {
      const html = page('x', `https://www.bricodepot.fr/${REF}`);
      expect(adapter.parseHtml(html, REF).prix_ttc).toBe(139);
    });
  });

  it('throws NOT_FOUND on HTTP 404', async () => {
    mockPage('', 404);
    await expect(adapter.getPrice(REF)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('throws RATE_LIMIT on HTTP 429', async () => {
    mockPage('', 429);
    await expect(adapter.getPrice(REF)).rejects.toMatchObject({ code: 'RATE_LIMIT' });
  });

  it('throws RATE_LIMIT on HTTP 403 (anti-scraping block)', async () => {
    mockPage('', 403);
    await expect(adapter.getPrice(REF)).rejects.toMatchObject({ code: 'RATE_LIMIT' });
  });

  it('throws NETWORK_ERROR on HTTP 500', async () => {
    mockPage('', 500);
    await expect(adapter.getPrice(REF)).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
  });

  it('throws NETWORK_ERROR on connection refused', async () => {
    // No handler registered → MSW will throw
    server.use(http.get(PRODUCT_URL, () => HttpResponse.error()));
    await expect(adapter.getPrice(REF)).rejects.toBeInstanceOf(FetchError);
  });

  it('returns stock=0 when "Rupture de stock" text is present', async () => {
    const html =
      makeHtml({ price: 50.0 }).replace('bd-Stock--available', 'bd-Stock--available') +
      '<span>Rupture de stock</span>';
    mockPage(html);
    const result = await adapter.getPrice(REF);
    expect(result.stock).toBe(0);
  });

  it('returns stock=0 when "IndisponibleEnLigne" text is present', async () => {
    const html = makeHtml({ price: 50.0 }) + '<span>IndisponibleEnLigne</span>';
    mockPage(html);
    const result = await adapter.getPrice(REF);
    expect(result.stock).toBe(0);
  });

  it('uses /api/bricodepot-page path when window is defined (browser env)', async () => {
    // Simulate browser environment by defining globalThis.window
    (globalThis as Record<string, unknown>).window = {};
    const browserAdapter = new BricodepotAdapter({
      delayBetweenRequestsMs: 0,
      requestTimeoutMs: 5_000,
    });
    // Register handler for the browser proxy URL
    server.use(
      http.get(
        `http://localhost/api/bricodepot-page`,
        () => HttpResponse.text(makeHtml({ price: 99.0 }), { status: 200 }),
        { once: true }
      )
    );
    // Mock axios to intercept the relative URL
    const axiosMod = await import('axios');
    const getSpy = vi.spyOn(axiosMod.default, 'get').mockResolvedValueOnce({
      data: makeHtml({ price: 99.0 }),
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
    });
    const result = await browserAdapter.getPrice(REF);
    expect(result.prix_ttc).toBe(99.0);
    getSpy.mockRestore();
    delete (globalThis as Record<string, unknown>).window;
  });

  it('sends pasted cookies to the page endpoint in a custom header (browser env)', async () => {
    (globalThis as Record<string, unknown>).window = {};
    const axiosMod = await import('axios');
    const getSpy = vi.spyOn(axiosMod.default, 'get').mockResolvedValue({
      data: makeHtml({ price: 99.0 }),
      status: 200,
      statusText: 'OK',
      headers: {},
      config: {},
    });
    const opts = { delayBetweenRequestsMs: 0, requestTimeoutMs: 5_000 };
    await new BricodepotAdapter({ ...opts, cookies: 'JSESSIONID=abc123' }).getPrice(REF);
    await new BricodepotAdapter(opts).getPrice(REF);
    expect(getSpy.mock.calls[0][1]?.headers).toEqual({
      'X-Bricodepot-Cookies': 'JSESSIONID=abc123',
    });
    expect(getSpy.mock.calls[1][1]?.headers).toEqual({});
    getSpy.mockRestore();
    delete (globalThis as Record<string, unknown>).window;
  });

  it('injects Cookie header in Node when cookies are provided', async () => {
    const adapterWithCookies = new BricodepotAdapter({
      delayBetweenRequestsMs: 0,
      requestTimeoutMs: 5_000,
      cookies: 'JSESSIONID=abc123',
    });
    let receivedCookie: string | null = null;
    server.use(
      http.get(PRODUCT_URL, ({ request }) => {
        receivedCookie = request.headers.get('cookie');
        return HttpResponse.text(makeHtml({ price: 75.0 }), { status: 200 });
      })
    );
    const result = await adapterWithCookies.getPrice(REF);
    expect(result.prix_ttc).toBe(75.0);
    expect(receivedCookie).toBe('JSESSIONID=abc123');
  });

  // ── parseHtml unit tests ─────────────────────────────────────────────────

  describe('parseHtml', () => {
    it('ignores non-Product JSON-LD blocks', () => {
      const html = `<script type="application/ld+json">{"@type":"Organization"}</script>
        <div class="bd-Product-price bd-Product-price-national">
          <div class="bd-Price bd-Price-no-operation" data-price="99.00">
        </div>`;
      const result = adapter.parseHtml(html, REF);
      expect(result.prix_ttc).toBe(99.0);
    });

    it('converts TTC to HT at 20%', () => {
      const result = adapter.parseHtml(makeHtml({ price: 120.0 }), REF);
      expect(result.prix_ht).toBeCloseTo(100.0);
    });
  });

  // ── extractPriceFromJsonLd unit tests ────────────────────────────────────

  describe('extractPriceFromJsonLd', () => {
    it('returns null for HTML with no JSON-LD', () => {
      expect(adapter.extractPriceFromJsonLd('<html></html>')).toBeNull();
    });

    it('returns null when price is 0 or negative', () => {
      const html = `<script type="application/ld+json">
        {"@type":"Product","offers":{"price":0}}</script>`;
      expect(adapter.extractPriceFromJsonLd(html)).toBeNull();
    });

    it('handles numeric price field', () => {
      const html = `<script type="application/ld+json">
        {"@type":"Product","offers":{"price":77.9}}</script>`;
      expect(adapter.extractPriceFromJsonLd(html)).toBe(77.9);
    });
  });
});
