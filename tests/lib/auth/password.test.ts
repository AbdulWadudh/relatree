import { describe, expect, test } from 'bun:test';
import { hashPassword, validatePassword, verifyPassword } from '@/lib/auth/password';

describe('validatePassword', () => {
  test('accepts a reasonable password', () => {
    expect(validatePassword('correct-horse-battery').ok).toBe(true);
  });

  test('rejects short ones with a field-scoped message', () => {
    const result = validatePassword('short');
    expect(result.ok).toBe(false);
    if (!result.ok && result.error.kind === 'invalid_input') {
      expect(result.error.field).toBe('password');
      expect(result.error.message).toContain('10');
    }
  });

  test('rejects absurdly long ones', () => {
    // Argon2 cost scales with input, so an unbounded field is a free way to burn server CPU.
    expect(validatePassword('a'.repeat(5_000)).ok).toBe(false);
  });
});

describe('hashPassword / verifyPassword', () => {
  test('round-trips', async () => {
    const hash = await hashPassword('correct-horse-battery');
    expect(await verifyPassword('correct-horse-battery', hash)).toBe(true);
  });

  test('rejects the wrong password', async () => {
    const hash = await hashPassword('correct-horse-battery');
    expect(await verifyPassword('incorrect-horse-battery', hash)).toBe(false);
  });

  test('salts, so the same password hashes differently each time', async () => {
    const first = await hashPassword('correct-horse-battery');
    const second = await hashPassword('correct-horse-battery');
    expect(first).not.toBe(second);
    expect(await verifyPassword('correct-horse-battery', second)).toBe(true);
  });

  test('is argon2id', async () => {
    expect(await hashPassword('correct-horse-battery')).toStartWith('$argon2id$');
  });

  test('returns false for an account with no password, without throwing', async () => {
    // A Google-only account has `password_hash` empty; that is a normal row, not an error.
    expect(await verifyPassword('anything', null)).toBe(false);
    expect(await verifyPassword('anything', undefined)).toBe(false);
    expect(await verifyPassword('anything', '')).toBe(false);
  });

  test('treats a corrupt stored hash as a non-match rather than a crash', async () => {
    expect(await verifyPassword('anything', 'not-a-hash')).toBe(false);
  });
});
