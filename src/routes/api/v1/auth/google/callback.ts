import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { createRoute } from 'honox/factory';
import {
  clearedCookieOptions,
  decodeHandoff,
  OAUTH_COOKIE,
  SESSION_COOKIE,
  sessionCookieOptions,
} from '@/lib/auth/cookie';
import { fetchProviderProfile } from '@/lib/auth/google';
import { resolveProviderIdentity } from '@/lib/auth/identities';
import { issueSession } from '@/lib/auth/session';
import { timingSafeEqual } from '@/lib/auth/tokens';
import { serverLogger } from '@/lib/observability/server-logger';

/**
 * Google's redirect target. Registered in the Google console as
 * `${APP_BASE_URL}/api/v1/auth/google/callback`; Google matches it byte for byte, so this
 * path and `config.oauth.google.redirectUri` must move together.
 *
 * Errors here are redirects carrying a failure *kind*, never a rendered stack: the visitor
 * arrives from another origin and the detail belongs in the log, not the address bar.
 */
function bail(kind: string): Response {
  return new Response(null, { status: 303, headers: { location: `/signin?error=${kind}` } });
}

export default createRoute(async (c) => {
  const handoff = decodeHandoff(getCookie(c, OAUTH_COOKIE));
  deleteCookie(c, OAUTH_COOKIE, clearedCookieOptions());

  const denied = c.req.query('error');
  if (denied !== undefined) return bail('oauth_denied');

  const code = c.req.query('code');
  const state = c.req.query('state');
  if (handoff === null || code === undefined || state === undefined) {
    return bail('oauth_state_mismatch');
  }
  if (!timingSafeEqual(state, handoff.state)) return bail('oauth_state_mismatch');

  const profile = await fetchProviderProfile(code, handoff.codeVerifier);
  if (!profile.ok) {
    serverLogger().error('Google token exchange failed', { kind: profile.error.kind });
    return bail(profile.error.kind);
  }

  const account = await resolveProviderIdentity(profile.value);
  if (!account.ok) {
    serverLogger().error('Google identity resolution failed', { kind: account.error.kind });
    return bail(account.error.kind);
  }

  const session = await issueSession(account.value.id, {
    userAgent: c.req.header('user-agent') ?? undefined,
  });
  if (!session.ok) return bail(session.error.kind);

  setCookie(
    c,
    SESSION_COOKIE,
    session.value.token,
    sessionCookieOptions(session.value.expiresAt),
  );
  return c.redirect(handoff.redirectTo, 303);
});
