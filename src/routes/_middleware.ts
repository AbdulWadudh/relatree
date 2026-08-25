import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { createRoute } from 'honox/factory';
import { SESSION_COOKIE } from '@/lib/auth/cookie';
import { resolveSession } from '@/lib/auth/session';

/**
 * Serves `dist/static/*` in production; Vite serves assets itself in dev.
 *
 * `hono/bun` touches the global `Bun` at module-evaluation time, and Vite's dev SSR runner
 * executes these modules under Node — so a top-level `import { serveStatic } from 'hono/bun'`
 * throws `Bun is not defined` and 500s every route before any guard can run. It must stay a
 * lazy import inside the production branch.
 *
 * The process runs from the repo root, not `dist/`, so Bun picks up `.env` and `node_modules`
 * from their usual place — hence the `./dist` root.
 */
let handler: MiddlewareHandler | null = null;

async function staticHandler(): Promise<MiddlewareHandler> {
  if (handler === null) {
    const { serveStatic } = await import('hono/bun');
    handler = serveStatic({ root: './dist' });
  }
  return handler;
}

const serveAssets: MiddlewareHandler = async (c, next) => {
  if (!import.meta.env.PROD) return next();
  return (await staticHandler())(c, next);
};

/**
 * Resolves the session cookie to a user, for every request.
 *
 * Sets the variable unconditionally — `null` for an anonymous visitor — so a handler reading
 * `c.get('user')` can never see `undefined` and mistake "middleware did not run" for "nobody
 * is signed in". A dead or expired token is treated as anonymous rather than as an error:
 * a stale cookie is an ordinary state, not a fault.
 */
const resolveUser: MiddlewareHandler = async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token === undefined) {
    c.set('user', null);
    return next();
  }
  try {
    c.set('user', await resolveSession(token));
  } catch {
    c.set('user', null);
  }
  return next();
};

export default createRoute(serveAssets, resolveUser);
