/**
 * Opaque tokens and their stored hashes.
 *
 * Session tokens are 32 bytes from Web Crypto and only the SHA-256 hash reaches the database
 * (ARCHITECTURE.md §9), so a dump of the `Session` table cannot be replayed as a cookie.
 */
const TOKEN_BYTES = 32;

/** URL-safe base64 without padding: goes in a cookie and in a redirect query string. */
function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export function randomToken(bytes = TOKEN_BYTES): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/** SHA-256 as URL-safe base64. Used for the PKCE challenge, which Google specifies that way. */
export async function sha256Base64Url(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return base64Url(new Uint8Array(digest));
}

/**
 * Length-independent equality for secrets compared in application code.
 *
 * Session lookup compares hashes in the database rather than here, so this exists for the
 * OAuth `state` check, where both values arrive in the same request.
 */
export function timingSafeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    diff |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return diff === 0;
}
