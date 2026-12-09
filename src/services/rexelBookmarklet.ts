/**
 * src/services/rexelBookmarklet.ts
 *
 * "Envoyer à prixElek" bookmarklet: clicked on rexel.fr while signed in, it
 * reads the session token rexel.fr keeps in sessionStorage and opens prixElek
 * with the token in the URL fragment. The fragment never leaves the browser
 * (it is not sent to any server) and is removed as soon as it is read.
 */

import { extractAccountId } from '@/adapters/rexel';

/** Fragment key carrying the token: <site>/#rexel-token=<jwt> */
export const REXEL_TOKEN_HASH_KEY = 'rexel-token';

/** sessionStorage key where rexel.fr keeps base64(JSON{ jwttoken, … }) */
const REXEL_SESSION_KEY = 'jwt_token_data';

/** Build the `javascript:` URL to drag to the bookmarks bar. */
export function buildRexelBookmarklet(siteUrl: string): string {
  const target = JSON.stringify(`${siteUrl.split('#')[0]}#${REXEL_TOKEN_HASH_KEY}=`);
  const code =
    `(function(){try{` +
    `var d=JSON.parse(atob(sessionStorage.getItem(${JSON.stringify(REXEL_SESSION_KEY)})));` +
    `if(!d.jwttoken)throw 0;` +
    `location.href=${target}+encodeURIComponent(d.jwttoken)` +
    `}catch(e){alert("prixElek : connectez-vous d'abord sur rexel.fr, puis recliquez sur ce favori.")}})()`;
  return `javascript:${encodeURIComponent(code)}`;
}

/**
 * Read a Rexel token handed over in the URL fragment, and remove it from the
 * address bar. Returns null when there is none or when it is not a Rexel token.
 */
export function consumeRexelTokenFromUrl(
  loc: Pick<Location, 'hash' | 'pathname' | 'search'> = window.location,
  hist: Pick<History, 'replaceState'> = window.history
): string | null {
  const params = new URLSearchParams(loc.hash.replace(/^#/, ''));
  const token = params.get(REXEL_TOKEN_HASH_KEY);
  if (token === null) return null;
  hist.replaceState(null, '', `${loc.pathname}${loc.search}`);
  return extractAccountId(token) ? token : null;
}
