/**
 * src/config/proxy.ts
 *
 * Base URL of the server-side proxy used by the browser to reach supplier sites.
 *
 * - Dev: empty → same-origin paths handled by the Vite dev server (vite.config.ts).
 * - Production: set VITE_PROXY_BASE_URL at build time to the Cloudflare Worker URL
 *   (see worker/), e.g. https://prixelek-proxy.<account>.workers.dev
 */

/** Strips trailing slashes so callers can always append "/path". */
export function normalizeProxyBaseUrl(raw: string | undefined): string {
  return (raw ?? '').trim().replace(/\/+$/, '');
}

// import.meta.env is undefined when the adapters run in plain Node (CLI tools)
export const PROXY_BASE_URL = normalizeProxyBaseUrl(import.meta.env?.VITE_PROXY_BASE_URL);
