import { config } from '@/configs';

/**
 * Cookie names and options, in one place so a route never hand-rolls a flag.
 *
 * `SameSite=Lax` rather than `Strict`: the OAuth callback is a top-level GET navigation from
 * accounts.google.com, and `Strict` withholds the cookie on exactly that request, which breaks
 * the state check the cookie exists to perform.
 */
export const SESSION_COOKIE = config.session.cookieName;
export const OAUTH_COOKIE = `${config.session.cookieName}_oauth`;

/** Ten minutes is longer than any real consent screen and short enough to be disposable. */
const OAUTH_TTL_SECONDS = 600;

interface CookieOptions {
  readonly httpOnly: true;
  readonly secure: boolean;
  readonly sameSite: 'Lax';
  readonly path: string;
  readonly domain?: string;
  readonly maxAge?: number;
  readonly expires?: Date;
}

export function sessionCookieOptions(expiresAt: Date): CookieOptions {
  return {
    httpOnly: true,
    secure: config.session.secure,
    sameSite: 'Lax',
    path: '/',
    ...(config.session.cookieDomain === undefined
      ? {}
      : { domain: config.session.cookieDomain }),
    expires: expiresAt,
  };
}

export function clearedCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: config.session.secure,
    sameSite: 'Lax',
    path: '/',
    ...(config.session.cookieDomain === undefined
      ? {}
      : { domain: config.session.cookieDomain }),
    maxAge: 0,
  };
}

export function oauthCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: config.session.secure,
    sameSite: 'Lax',
    path: '/',
    maxAge: OAUTH_TTL_SECONDS,
  };
}

/** What the start route stashes for the callback to check. Not a secret store — a handoff. */
export interface OAuthHandoff {
  readonly state: string;
  readonly codeVerifier: string;
  /** Where to land after a successful sign-in. Same-origin paths only; see `safeRedirect`. */
  readonly redirectTo: string;
}

export function encodeHandoff(handoff: OAuthHandoff): string {
  return btoa(JSON.stringify(handoff)).replaceAll('+', '-').replaceAll('/', '_');
}

export function decodeHandoff(raw: string | undefined): OAuthHandoff | null {
  if (raw === undefined || raw.length === 0) return null;
  try {
    const json: unknown = JSON.parse(atob(raw.replaceAll('-', '+').replaceAll('_', '/')));
    if (typeof json !== 'object' || json === null) return null;
    const record: Record<string, unknown> = { ...json };
    const { state, codeVerifier, redirectTo } = record;
    if (typeof state !== 'string' || typeof codeVerifier !== 'string') return null;
    return {
      state,
      codeVerifier,
      redirectTo: typeof redirectTo === 'string' ? safeRedirect(redirectTo) : DEFAULT_LANDING,
    };
  } catch {
    return null;
  }
}

export const DEFAULT_LANDING = '/trees';

/** Anything below U+0020. Kept as a number so no control character appears in this source. */
const FIRST_PRINTABLE = 0x20;

/**
 * Only same-origin paths are ever redirected to.
 *
 * `?next=` is attacker-controlled, and an open redirect on a sign-in route is how a phishing
 * page borrows this domain's credibility. Anything protocol-relative, absolute, or otherwise
 * not a plain rooted path is discarded rather than repaired.
 *
 * Backslashes and control characters are rejected outright because browsers normalise several
 * of them to `/`, which turns an apparently rooted path back into a protocol-relative one
 * after this check has already passed it.
 */
export function safeRedirect(
  candidate: string | undefined,
  fallback = DEFAULT_LANDING,
): string {
  if (candidate === undefined || candidate.length === 0) return fallback;
  if (!candidate.startsWith('/') || candidate.startsWith('//')) return fallback;
  for (const character of candidate) {
    const code = character.codePointAt(0) ?? 0;
    if (code < FIRST_PRINTABLE || character === '\\') return fallback;
  }
  return candidate;
}
