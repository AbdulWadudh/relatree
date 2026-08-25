import { deleteCookie, getCookie } from 'hono/cookie';
import { createRoute } from 'honox/factory';
import { clearedCookieOptions, SESSION_COOKIE } from '@/lib/auth/cookie';
import { revokeSession } from '@/lib/auth/session';

/**
 * POST, never GET: a sign-out reachable by navigation can be triggered by any image tag on
 * any page, which is a nuisance rather than a breach but is trivially avoided.
 *
 * The row is deleted as well as the cookie cleared, so a token captured earlier stops working
 * rather than merely stopping being sent.
 */
export const POST = createRoute(async (c) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token !== undefined) await revokeSession(token);
  deleteCookie(c, SESSION_COOKIE, clearedCookieOptions());
  return c.redirect('/', 303);
});
