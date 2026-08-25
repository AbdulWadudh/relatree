import { setCookie } from 'hono/cookie';
import { createRoute } from 'honox/factory';
import { SESSION_COOKIE, safeRedirect, sessionCookieOptions } from '@/lib/auth/cookie';
import { field } from '@/lib/auth/form';
import { issueSession } from '@/lib/auth/session';
import { authenticateWithPassword } from '@/lib/auth/users';

export const POST = createRoute(async (c) => {
  const body = await c.req.parseBody();
  const next = safeRedirect(field(body, 'next') || undefined);

  const account = await authenticateWithPassword(field(body, 'email'), field(body, 'password'));
  if (!account.ok) {
    return c.redirect(`/signin?error=${account.error.kind}`, 303);
  }

  const session = await issueSession(account.value.id, {
    userAgent: c.req.header('user-agent') ?? undefined,
  });
  if (!session.ok) return c.redirect(`/signin?error=${session.error.kind}`, 303);

  setCookie(
    c,
    SESSION_COOKIE,
    session.value.token,
    sessionCookieOptions(session.value.expiresAt),
  );
  return c.redirect(next, 303);
});
