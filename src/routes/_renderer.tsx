import { reactRenderer } from '@hono/react-renderer';
import { config } from '@/configs';
import { buildRumConfig, serializeRumConfig } from '@/rum-config';

const isProd = import.meta.env.PROD;
const rumConfig = buildRumConfig();
/*
 * Client filenames are stable (see vite.config.ts), so cache busting rides on the app
 * version rather than a content hash. Bump `config.app.version` when shipping client changes.
 */
const bust = `?v=${config.app.version}`;
/**
 * Installs what `@vitejs/plugin-react` would normally put in `index.html`. Statements are
 * semicolon-separated on one line so the source survives being embedded as an attribute.
 */
const REACT_REFRESH_PREAMBLE = [
  'import RefreshRuntime from "/@react-refresh";',
  'RefreshRuntime.injectIntoGlobalHook(window);',
  'window.$RefreshReg$ = () => {};',
  'window.$RefreshSig$ = () => (type) => type;',
  'window.__vite_plugin_react_preamble_installed__ = true;',
].join(' ');

const stylesheet = isProd ? `/static/style.css${bust}` : '/src/style.css';
const clientEntry = isProd ? `/static/client.js${bust}` : '/src/client.ts';

export default reactRenderer(({ children, title, surface }) => {
  const pageTitle = title === undefined ? config.app.name : `${title} · ${config.app.name}`;

  return (
    <html lang="en" className="h-full">
      <head>
        <meta charSet="utf-8" />
        {/*
          viewport-fit=cover pairs with the safe-area padding in AppShell.
          No `maximum-scale`: capping zoom blocks users who need to magnify text.
        */}
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        <title>{pageTitle}</title>
        <meta name="description" content={config.app.description} />
        <link rel="icon" href={config.assets.favicon} sizes="32x32" />
        <link rel="apple-touch-icon" href={config.assets.mark} />
        {/* Share links are the product's growth loop, so the card metadata is not optional. */}
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={config.app.name} />
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={config.app.description} />
        <meta property="og:image" content={`${config.app.baseUrl}${config.assets.mark}`} />
        <meta name="twitter:card" content="summary_large_image" />
        {/* theme-color must match the painted background, per theme — not the brand colour. */}
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content="#ffffff" />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#09090b" />
        <link rel="stylesheet" href={stylesheet} />
        {rumConfig === null ? null : (
          <script
            type="application/json"
            id="rum-config"
            // JSON in a script tag, not inline JS: no eval, CSP-safe, read by client.ts.
            dangerouslySetInnerHTML={{ __html: serializeRumConfig(rumConfig) }}
          />
        )}
        {/*
          Dev only. `@vitejs/plugin-react` normally injects the Fast Refresh preamble through
          Vite's `transformIndexHtml`, but HonoX renders the document through the React SSR
          renderer and there is no `index.html` for that hook to touch. Without the preamble,
          the guard at the top of every transformed island module throws
          "can't detect preamble" on import, `hydrateRoot` never runs, and the page silently
          ships as static markup with dead event handlers. Must precede the client entry.
        */}
        {isProd ? null : (
          <script
            type="module"
            // Static string, no interpolation: nothing user-supplied reaches this.
            dangerouslySetInnerHTML={{ __html: REACT_REFRESH_PREAMBLE }}
          />
        )}
        <script type="module" src={clientEntry} defer={true} />
      </head>
      <body className="h-full" data-surface={surface}>
        <a
          href="#main"
          className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:start-4 focus-visible:top-4 focus-visible:z-50 focus-visible:rounded-md focus-visible:bg-background focus-visible:px-4 focus-visible:py-2 focus-visible:font-medium focus-visible:text-sm focus-visible:ring-2 focus-visible:ring-ring"
        >
          Skip to main content
        </a>
        <div id="root" className="h-full">
          {children}
        </div>
      </body>
    </html>
  );
});
