/**
 * src/adapters/bricodepot.ts
 *
 * Adapter for bricodepot.fr (ATG Web Commerce CMS).
 *
 * Anti-scraping — ATG Web Commerce requires session cookies (JSESSIONID,
 * DYN_USER_ID, f5avr*).  The user pastes the Cookie: header value from a
 * working browser request once; stored in localStorage under
 * prixelek_bricodepot_cookies and injected on every request.
 */

import axios from 'axios';
import { SupplierAdapter } from './base';
import { FetchError } from '@/types/error';
import type { SupplierPrice } from '@/types/price';
import type { ScrapingConfig } from './materielelectrique';
import { loadScrapingConfig } from './materielelectrique';
import { SUPPLIERS } from '@/config/suppliers';
import { PROXY_BASE_URL } from '@/config/proxy';
import { authHeaders } from '@/services/authToken';

const VAT_RATE = SUPPLIERS.find((s) => s.id === 'bricodepot')!.vatRate;

const BASE_URL = 'https://www.bricodepot.fr';

/** JSON-LD script blocks; the site adds data-* attributes to the tag. */
const JSON_LD_BLOCK = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;

/** Price Bricodepot publishes for products it no longer sells */
const PLACEHOLDER_PRICE = 888888;

/** Request header carrying the pasted session cookies to /api/bricodepot-page */
export const BRICODEPOT_COOKIES_HEADER = 'X-Bricodepot-Cookies';

function getProductUrl(reference: string): string {
  if (typeof window !== 'undefined') {
    // Browser: use the server-side page endpoint (Vite dev-server plugin locally,
    // Cloudflare Worker in production) — the site cannot be fetched cross-origin.
    return `${PROXY_BASE_URL}/api/bricodepot-page?path=${encodeURIComponent(reference)}`;
  }
  return `${BASE_URL}/${reference}`;
}

const BROWSER_HEADERS = {
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'fr,fr-FR;q=0.9,en-US;q=0.8,en;q=0.7',
  'Accept-Encoding': 'gzip, deflate, br, zstd',
  Connection: 'keep-alive',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  Priority: 'u=0, i',
  TE: 'trailers',
} as const;

interface SchemaOffer {
  '@type'?: string;
  price?: number | string;
  priceCurrency?: string;
  availability?: string;
}

interface SchemaProduct {
  '@type': string;
  sku?: string;
  gtin13?: string;
  name?: string;
  offers?: SchemaOffer;
}

/** Constructor options */
export interface BricodepotConfig extends Partial<ScrapingConfig> {
  /** Raw Cookie: header value from a working browser session */
  cookies?: string;
}

export class BricodepotAdapter extends SupplierAdapter {
  readonly supplierId = 'bricodepot';

  private readonly config: ScrapingConfig;
  private readonly cookies: string;
  private lastRequestAt = 0;

  constructor(config?: BricodepotConfig) {
    super();
    const { cookies, ...rest } = config ?? {};
    this.config = loadScrapingConfig(rest);
    this.cookies = cookies?.trim() ?? '';
  }

  private async throttle(): Promise<void> {
    const elapsed = Date.now() - this.lastRequestAt;
    const delay = this.config.delayBetweenRequestsMs;
    if (elapsed < delay) {
      await new Promise((r) => setTimeout(r, delay - elapsed));
    }
    this.lastRequestAt = Date.now();
  }

  async getPrice(reference: string): Promise<SupplierPrice> {
    await this.throttle();

    const isBrowser = typeof window !== 'undefined';
    const productUrl = getProductUrl(reference);

    const headers: Record<string, string> = {
      'User-Agent': this.config.userAgent,
      ...BROWSER_HEADERS,
      Referer: `${BASE_URL}/`,
      'Sec-Fetch-Site': 'same-origin',
    };

    // Node sends the Cookie header itself. Browsers forbid setting it, so the
    // session cookies travel in a custom header that /api/bricodepot-page
    // turns back into Cookie on the server side.
    if (!isBrowser && this.cookies) headers['Cookie'] = this.cookies;
    const browserHeaders: Record<string, string> = {
      ...(this.cookies ? { [BRICODEPOT_COOKIES_HEADER]: this.cookies } : {}),
      ...authHeaders(), // Google sign-in for the production proxy; empty otherwise
    };

    let html: string;
    try {
      const response = await axios.get<ArrayBuffer | string>(productUrl, {
        // Browser calls /api/bricodepot-page which returns decoded text.
        // Node calls bricodepot.fr directly — use arraybuffer for UTF-8 safety.
        responseType: isBrowser ? 'text' : 'arraybuffer',
        headers: isBrowser ? browserHeaders : headers, // endpoint adds the browser-like headers
        timeout: this.config.requestTimeoutMs,
        maxRedirects: 5,
      });
      html =
        typeof response.data === 'string'
          ? response.data
          : new TextDecoder('utf-8').decode(response.data as ArrayBuffer);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        if (status === 429 || status === 403) {
          throw new FetchError({
            code: 'RATE_LIMIT',
            supplierId: this.supplierId,
            message:
              status === 403
                ? 'Bricodepot 403 — session expirée, recollectez les cookies via le bouton 🍪'
                : 'Rate limited by bricodepot.fr',
            statusCode: status,
            retryable: false,
          });
        }
        if (status === 404) {
          throw new FetchError({
            code: 'NOT_FOUND',
            supplierId: this.supplierId,
            message: `Page introuvable : ${reference}`,
            statusCode: 404,
            retryable: false,
          });
        }
        throw new FetchError({
          code: 'NETWORK_ERROR',
          supplierId: this.supplierId,
          message: err.message,
          statusCode: status,
          retryable: true,
        });
      }
      throw new FetchError({
        code: 'NETWORK_ERROR',
        supplierId: this.supplierId,
        message: String(err),
        retryable: true,
      });
    }

    return this.parseHtml(html, reference);
  }

  parseHtml(html: string, reference: string): SupplierPrice {
    this.assertPageMatchesReference(html, reference);
    const jsonLdPrice = this.extractPriceFromJsonLd(html);
    if (jsonLdPrice !== null) return this.buildSupplierPrice(jsonLdPrice, html);
    const dataPrice = this.extractPriceFromDataAttr(html);
    if (dataPrice !== null) return this.buildSupplierPrice(dataPrice, html);
    throw new FetchError({
      code: 'PARSE_ERROR',
      supplierId: this.supplierId,
      message: `Prix introuvable sur la page Bricodepot : ${reference}`,
      retryable: false,
    });
  }

  /**
   * Bricodepot answers 200 with another product's page when a product address
   * is retired, so a price is only trusted when the page is the one asked for.
   *  - `p/<barcode>/<slug>`: the page's product barcode must be <barcode>.
   *  - legacy `catalogue/…`: the canonical URL, when present, must still be that path.
   */
  private assertPageMatchesReference(html: string, reference: string): void {
    const mismatch = (detail: string): FetchError =>
      new FetchError({
        code: 'NOT_FOUND',
        supplierId: this.supplierId,
        message: `Bricodepot a renvoyé un autre produit (${detail}) — référence à mettre à jour : ${reference}`,
        retryable: false,
      });

    const barcode = reference.match(/^p\/(\d+)\//)?.[1];
    if (barcode) {
      const ids = this.readProducts(html).flatMap((p) => [p.sku, p.gtin13]);
      const known = ids.filter((id): id is string => typeof id === 'string' && id !== '');
      if (known.length > 0 && !known.includes(barcode)) throw mismatch(known[0]);
      return;
    }

    const canonical = html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/i)?.[1];
    if (canonical && !canonical.includes(reference)) throw mismatch(canonical);
  }

  private readProducts(html: string): SchemaProduct[] {
    const products: SchemaProduct[] = [];
    const blocks = html.match(JSON_LD_BLOCK) ?? [];
    for (const block of blocks) {
      try {
        const obj: unknown = JSON.parse(block.replace(/<\/?script[^>]*>/gi, '').trim());
        if (obj && typeof obj === 'object' && (obj as SchemaProduct)['@type'] === 'Product') {
          products.push(obj as SchemaProduct);
        }
      } catch {
        // not JSON — ignore this block
      }
    }
    return products;
  }

  extractPriceFromJsonLd(html: string): number | null {
    for (const product of this.readProducts(html)) {
      const raw = product.offers?.price;
      if (raw === undefined || raw === null) continue;
      const parsed = typeof raw === 'number' ? raw : parseFloat(String(raw));
      // Bricodepot publishes 888888 as a placeholder for products it no longer prices.
      if (!isNaN(parsed) && parsed > 0 && parsed < PLACEHOLDER_PRICE) return parsed;
    }
    return null;
  }

  extractPriceFromDataAttr(html: string): number | null {
    const m = html.match(
      /class="bd-Product-price[^"]*bd-Product-price-national"[\s\S]*?data-price="([\d.]+)"/
    );
    if (m) {
      const parsed = parseFloat(m[1]);
      if (!isNaN(parsed) && parsed > 0) return parsed;
    }
    return null;
  }

  private buildSupplierPrice(priceTtc: number, html: string): SupplierPrice {
    const prix_ht = Math.round((priceTtc / (1 + VAT_RATE)) * 100) / 100;
    const outOfStock =
      html.includes('schema.org/OutOfStock') ||
      html.includes('bd-Stock--unavailable') ||
      html.includes('Rupture de stock') ||
      html.includes('IndisponibleEnLigne');
    return {
      prix_ht,
      prix_ttc: priceTtc,
      stock: outOfStock ? 0 : 1,
      unite: 'pièce',
      fetchedAt: new Date().toISOString(),
    };
  }
}
