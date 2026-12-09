/**
 * src/config/proxy.test.ts
 */
import { describe, it, expect } from 'vitest';
import { normalizeProxyBaseUrl, PROXY_BASE_URL } from './proxy';

describe('normalizeProxyBaseUrl', () => {
  it('returns an empty string when unset', () => {
    expect(normalizeProxyBaseUrl(undefined)).toBe('');
    expect(normalizeProxyBaseUrl('  ')).toBe('');
  });

  it('strips trailing slashes and whitespace', () => {
    expect(normalizeProxyBaseUrl(' https://proxy.example// ')).toBe('https://proxy.example');
  });

  it('defaults to same-origin paths in tests and dev', () => {
    expect(PROXY_BASE_URL).toBe('');
  });
});
