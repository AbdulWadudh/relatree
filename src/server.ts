import { showRoutes } from 'hono/dev';
import { createApp, type ServerOptions } from 'honox/server';

/*
 * HonoX hardcodes `import.meta.glob('/app/routes/**')` in its defaults, and `root` only
 * affects how matched paths are turned into URLs. Because Vite analyses `import.meta.glob`
 * statically, the pattern cannot be a variable — so the globs are supplied explicitly here.
 * Keep these in sync with the routes directory if it ever moves again.
 */
const app = createApp({
  root: '/src/routes',
  ROUTES: import.meta.glob('/src/routes/**/*.{ts,tsx,md,mdx}', {
    eager: true,
  }) as ServerOptions['ROUTES'],
  RENDERER: import.meta.glob('/src/routes/**/_renderer.tsx', {
    eager: true,
  }) as ServerOptions['RENDERER'],
  NOT_FOUND: import.meta.glob('/src/routes/**/_404.{ts,tsx}', {
    eager: true,
  }) as ServerOptions['NOT_FOUND'],
  ERROR: import.meta.glob('/src/routes/**/_error.{ts,tsx}', {
    eager: true,
  }) as ServerOptions['ERROR'],
  MIDDLEWARE: import.meta.glob('/src/routes/**/_middleware.{ts,tsx}', {
    eager: true,
  }) as ServerOptions['MIDDLEWARE'],
});

if (import.meta.env?.DEV) {
  showRoutes(app);
}

export default app;
