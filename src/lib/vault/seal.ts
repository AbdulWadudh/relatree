/**
 * AES-256-GCM sealing for user-supplied provider keys, via Web Crypto only.
 *
 * A bring-your-own-key flow means the database holds credentials that belong to the user and
 * that we can never legitimately need to read outside of a request they initiated. Sealed
 * values are opaque at rest: a database dump without `RELATREE_VAULT_KEY` yields nothing.
 */

const ALGORITHM = 'AES-GCM';
const IV_BYTES = 12;
const KEY_BYTES = 32;
const PREFIX = 'v1';

export class VaultError extends Error {
  override readonly name = 'VaultError';
}

const keyCache = new Map<string, CryptoKey>();

async function importKey(keyHex: string): Promise<CryptoKey> {
  const cached = keyCache.get(keyHex);
  if (cached !== undefined) return cached;

  const bytes = hexToBytes(keyHex);
  if (bytes.length !== KEY_BYTES) {
    throw new VaultError(
      `RELATREE_VAULT_KEY must be ${KEY_BYTES} bytes (${KEY_BYTES * 2} hex characters), got ${bytes.length}.`,
    );
  }

  const key = await crypto.subtle.importKey('raw', bytes, ALGORITHM, false, [
    'encrypt',
    'decrypt',
  ]);
  keyCache.set(keyHex, key);
  return key;
}

/** Returns `v1.<iv-base64>.<ciphertext-base64>`. */
export async function seal(plaintext: string, keyHex: string): Promise<string> {
  const key = await importKey(keyHex);
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ciphertext = await crypto.subtle.encrypt(
    { name: ALGORITHM, iv },
    key,
    new TextEncoder().encode(plaintext),
  );
  return `${PREFIX}.${toBase64(iv)}.${toBase64(new Uint8Array(ciphertext))}`;
}

export async function unseal(sealed: string, keyHex: string): Promise<string> {
  const [version, ivPart, ciphertextPart] = sealed.split('.');
  if (version !== PREFIX || ivPart === undefined || ciphertextPart === undefined) {
    throw new VaultError('Sealed value is malformed or uses an unknown version.');
  }

  const key = await importKey(keyHex);
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: ALGORITHM, iv: fromBase64(ivPart) },
      key,
      fromBase64(ciphertextPart),
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    // GCM authentication failure: wrong vault key, or the ciphertext was tampered with.
    throw new VaultError('Sealed value could not be opened.');
  }
}

export function generateVaultKey(): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(KEY_BYTES)));
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const normalized = hex.trim().toLowerCase();
  if (normalized.length % 2 !== 0 || /[^0-9a-f]/.test(normalized)) {
    throw new VaultError('RELATREE_VAULT_KEY must be a hex string.');
  }
  const bytes = new Uint8Array(normalized.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(normalized.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array<ArrayBuffer>): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}
