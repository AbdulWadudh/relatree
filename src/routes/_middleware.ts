import type { MiddlewareHandler } from 'hono';
import { createRoute } from 'honox/factory';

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

export default createRoute(async (c, next) => {
  if (!import.meta.env.PROD) return next();
  return (await staticHandler())(c, next);
});
