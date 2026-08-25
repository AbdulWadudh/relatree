import { setCookie } from 'hono/cookie';
import { createRoute } from 'honox/factory';
import { config } from '@/configs';
import { SESSION_COOKIE, safeRedirect, sessionCookieOptions } from '@/lib/auth/cookie';
import { field, looksLikeEmail } from '@/lib/auth/form';
import { issueSession } from '@/lib/auth/session';
import { createUserWithPassword } from '@/lib/auth/users';

function back(kind: string): Response {
  return new Response(null, { status: 303, headers: { location: `/signup?error=${kind}` } });
}

export const POST = createRoute(async (c) => {
  const body = await c.req.parseBody();
  const email = field(body, 'email');
  const password = field(body, 'password');
  const displayName = field(body, 'displayName').trim();

  if (!looksLikeEmail(email)) return back('invalid_email');
  if (displayName.length === 0 || displayName.length > 120) return back('invalid_name');

  const created = await createUserWithPassword({
    email,
    password,
    displayName,
    locale: config.app.defaultLocale,
  });
  if (!created.ok) {
    return back(created.error.kind === 'invalid_input' ? 'weak_password' : created.error.kind);
  }

  const session = await issueSession(created.value.id, {
    userAgent: c.req.header('user-agent') ?? undefined,
  });
  if (!session.ok) return back(session.error.kind);

  setCookie(
    c,
    SESSION_COOKIE,
    session.value.token,
    sessionCookieOptions(session.value.expiresAt),
  );
  return c.redirect(safeRedirect(field(body, 'next') || undefined), 303);
});
