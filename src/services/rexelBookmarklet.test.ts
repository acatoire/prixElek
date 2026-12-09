import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildRexelBookmarklet,
  consumeRexelTokenFromUrl,
  REXEL_TOKEN_HASH_KEY,
} from './rexelBookmarklet';

const PAYLOAD = btoa(JSON.stringify({ ERPCustomerID: { accountNumber: '987654' } }))
  .replace(/=/g, '')
  .replace(/\+/g, '-')
  .replace(/\//g, '_');
const VALID_TOKEN = `hdr.${PAYLOAD}.sig`;

function loc(hash: string) {
  return { hash, pathname: '/app/', search: '?a=1' };
}

describe('consumeRexelTokenFromUrl', () => {
  it('returns the token and removes it from the address bar', () => {
    const replaceState = vi.fn();
    const token = consumeRexelTokenFromUrl(
      loc(`#${REXEL_TOKEN_HASH_KEY}=${encodeURIComponent(VALID_TOKEN)}`),
      { replaceState }
    );
    expect(token).toBe(VALID_TOKEN);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/app/?a=1');
  });

  it('returns null and leaves the URL alone when there is no token', () => {
    const replaceState = vi.fn();
    expect(consumeRexelTokenFromUrl(loc('#other=1'), { replaceState })).toBeNull();
    expect(consumeRexelTokenFromUrl(loc(''), { replaceState })).toBeNull();
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('rejects a value that is not a Rexel token, but still cleans the URL', () => {
    const replaceState = vi.fn();
    expect(
      consumeRexelTokenFromUrl(loc(`#${REXEL_TOKEN_HASH_KEY}=garbage`), { replaceState })
    ).toBeNull();
    expect(replaceState).toHaveBeenCalled();
  });
});

describe('buildRexelBookmarklet', () => {
  afterEach(() => {
    sessionStorage.clear();
    vi.unstubAllGlobals();
  });

  /** Run the bookmarklet as the browser would, against a fake page. */
  function run(bookmarklet: string) {
    const page = { href: '' };
    const alert = vi.fn();
    const code = decodeURIComponent(bookmarklet.replace(/^javascript:/, ''));
    new Function('location', 'alert', code)(page, alert);
    return { page, alert };
  }

  it('is a javascript: URL', () => {
    expect(buildRexelBookmarklet('https://site.example/')).toMatch(/^javascript:/);
  });

  it('sends the rexel.fr session token to the site in the URL fragment', () => {
    sessionStorage.setItem('jwt_token_data', btoa(JSON.stringify({ jwttoken: VALID_TOKEN })));
    const { page, alert } = run(buildRexelBookmarklet('https://site.example/app/#old'));
    expect(page.href).toBe(
      `https://site.example/app/#${REXEL_TOKEN_HASH_KEY}=${encodeURIComponent(VALID_TOKEN)}`
    );
    expect(alert).not.toHaveBeenCalled();
    // …and the site reads back exactly that token
    const hash = page.href.slice(page.href.indexOf('#'));
    expect(consumeRexelTokenFromUrl(loc(hash), { replaceState: vi.fn() })).toBe(VALID_TOKEN);
  });

  it('tells the user to sign in when rexel.fr has no session', () => {
    const { page, alert } = run(buildRexelBookmarklet('https://site.example/'));
    expect(page.href).toBe('');
    expect(alert).toHaveBeenCalledOnce();
  });
});
