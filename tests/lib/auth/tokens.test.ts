import { describe, expect, test } from 'bun:test';
import { randomToken, sha256Base64Url, sha256Hex, timingSafeEqual } from '@/lib/auth/tokens';

describe('randomToken', () => {
  test('is URL-safe and unpadded, so it can sit in a cookie or a query string', () => {
    for (let index = 0; index < 50; index += 1) {
      expect(randomToken()).toMatch(/^[A-Za-z0-9_-]+$/);
    }
  });

  test('does not repeat across a large sample', () => {
    const seen = new Set(Array.from({ length: 500 }, () => randomToken()));
    expect(seen.size).toBe(500);
  });

  test('length tracks the requested byte count', () => {
    expect(randomToken(24).length).toBeLessThan(randomToken(48).length);
  });
});

describe('sha256', () => {
  // The canonical NIST vector, so a change of implementation is caught rather than assumed.
  test('hex matches the published digest for "abc"', async () => {
    expect(await sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  test('hex is stable and 64 characters', async () => {
    const digest = await sha256Hex('relatree');
    expect(digest).toHaveLength(64);
    expect(digest).toBe(await sha256Hex('relatree'));
  });

  test('base64url form is URL-safe and unpadded, as PKCE requires', async () => {
    const challenge = await sha256Base64Url('a-code-verifier');
    expect(challenge).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(challenge).not.toContain('=');
  });

  test('different inputs give different digests', async () => {
    expect(await sha256Hex('a')).not.toBe(await sha256Hex('b'));
  });
});

describe('timingSafeEqual', () => {
  test('is true only for identical strings', () => {
    expect(timingSafeEqual('abc', 'abc')).toBe(true);
    expect(timingSafeEqual('abc', 'abd')).toBe(false);
  });

  test('handles differing lengths without throwing', () => {
    expect(timingSafeEqual('short', 'a-much-longer-value')).toBe(false);
    expect(timingSafeEqual('', '')).toBe(true);
    expect(timingSafeEqual('', 'x')).toBe(false);
  });

  test('compares by content, not by reference', () => {
    expect(timingSafeEqual('state-token', ['state', 'token'].join('-'))).toBe(true);
  });
});
