/**
 * src/config/auth.ts
 *
 * Google sign-in configuration.
 *
 * Sign-in is enforced by the production proxy (worker/), which checks the
 * Google account against a list of allowed e-mails. The app only shows the
 * sign-in screen and passes the Google ID token along with proxy requests.
 */

import { PROXY_BASE_URL } from './proxy';

/** OAuth client ID from Google Cloud console. Empty → sign-in disabled. */
export const GOOGLE_CLIENT_ID = (import.meta.env?.VITE_GOOGLE_CLIENT_ID ?? '').trim();

/**
 * Sign-in needs the production proxy: without it (dev), requests go through
 * the Vite dev server straight to the supplier sites, which must never
 * receive the Google token.
 */
export const AUTH_ENABLED = GOOGLE_CLIENT_ID !== '' && PROXY_BASE_URL !== '';
