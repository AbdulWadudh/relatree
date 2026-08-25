import type { AuthResult } from './types';
import { fail, ok } from './types';

/**
 * Argon2id, via Bun's built-in. No dependency: `Bun.password` is the algorithm the toolchain
 * already ships, and its defaults track OWASP guidance without a parameter table to maintain.
 */
const MIN_LENGTH = 10;
const MAX_LENGTH = 200;

export function validatePassword(plain: string): AuthResult<string> {
  if (plain.length < MIN_LENGTH) {
    return fail({
      kind: 'invalid_input',
      field: 'password',
      message: `Use at least ${MIN_LENGTH} characters.`,
    });
  }
  /*
   * Argon2 will happily hash a megabyte and take a proportional amount of CPU doing it, which
   * turns an unauthenticated form into a cheap way to burn the server's cores.
   */
  if (plain.length > MAX_LENGTH) {
    return fail({
      kind: 'invalid_input',
      field: 'password',
      message: `Use at most ${MAX_LENGTH} characters.`,
    });
  }
  return ok(plain);
}

export async function hashPassword(plain: string): Promise<string> {
  return Bun.password.hash(plain, { algorithm: 'argon2id' });
}

/**
 * Constant-time where it matters, and safe when the account has no password at all.
 *
 * A Google-only user has `password_hash` empty (SCHEMA.md §7.2). Returning false immediately
 * for that case is correct, but it also returns *faster* than a real comparison, which leaks
 * "this address exists but is OAuth-only" to anyone timing the endpoint. The dummy verify
 * keeps the two paths comparable.
 */
const ABSENT_HASH_PLACEHOLDER =
  '$argon2id$v=19$m=65536,t=2,p=1$YWJjZGVmZ2hpamtsbW5vcA$0000000000000000000000000000000000000000000';

export async function verifyPassword(
  plain: string,
  hash: string | null | undefined,
): Promise<boolean> {
  if (hash === null || hash === undefined || hash.length === 0) {
    await Bun.password.verify(plain, ABSENT_HASH_PLACEHOLDER).catch(() => false);
    return false;
  }
  try {
    return await Bun.password.verify(plain, hash);
  } catch {
    // A malformed stored hash is a corrupt row, not a valid credential.
    return false;
  }
}
