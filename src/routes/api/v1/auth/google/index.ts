import { setCookie } from 'hono/cookie';
import { createRoute } from 'honox/factory';
import {
  encodeHandoff,
  OAUTH_COOKIE,
  oauthCookieOptions,
  safeRedirect,
} from '@/lib/auth/cookie';
import { buildAuthorizationRequest } from '@/lib/auth/google';

/**
 * Starts Google sign-in.
 *
 * The `state` and the PKCE verifier are stashed in a short-lived HttpOnly cookie rather than
 * in server memory: the callback arrives as a fresh top-level navigation and may well land on
 * a different process behind a load balancer, so anything held in memory here would not be
 * there to check against.
 */
export default createRoute(async (c) => {
  const request = await buildAuthorizationRequest();
  if (!request.ok) {
    return c.redirect(`/signin?error=${request.error.kind}`, 303);
  }

  setCookie(
    c,
    OAUTH_COOKIE,
    encodeHandoff({
      state: request.value.state,
      codeVerifier: request.value.codeVerifier,
      redirectTo: safeRedirect(c.req.query('next')),
    }),
    oauthCookieOptions(),
  );

  return c.redirect(request.value.url, 302);
});
