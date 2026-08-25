import { describe, expect, test } from 'bun:test';
import { field, looksLikeEmail } from '@/lib/auth/form';

describe('field', () => {
  test('reads a string value', () => {
    expect(field({ email: 'a@b.co' }, 'email')).toBe('a@b.co');
  });

  test('reads an absent key as empty rather than undefined', () => {
    expect(field({}, 'email')).toBe('');
  });

  test('treats a non-string value as absent', () => {
    // `parseBody` yields `string | File`; a File where a string belongs is a malformed
    // request, not a value worth coercing.
    expect(field({ email: new File([], 'x.txt') }, 'email')).toBe('');
    expect(field({ email: 42 }, 'email')).toBe('');
    expect(field({ email: null }, 'email')).toBe('');
  });
});

describe('looksLikeEmail', () => {
  test('accepts ordinary addresses', () => {
    expect(looksLikeEmail('a@b.co')).toBe(true);
    expect(looksLikeEmail('first.last+tag@sub.example.com')).toBe(true);
  });

  test('rejects obvious non-addresses', () => {
    expect(looksLikeEmail('')).toBe(false);
    expect(looksLikeEmail('no-at-sign')).toBe(false);
    expect(looksLikeEmail('a@b')).toBe(false);
    expect(looksLikeEmail('a b@c.co')).toBe(false);
    expect(looksLikeEmail('@b.co')).toBe(false);
  });

  test('rejects anything past the column width', () => {
    expect(looksLikeEmail(`${'a'.repeat(320)}@b.co`)).toBe(false);
  });
});
