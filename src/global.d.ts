/**
 * Declaration merging for the renderer's per-page props. Anything a route may pass as the
 * second argument to `c.render()` must be declared here.
 */
declare module '@hono/react-renderer' {
  interface Props {
    title?: string;
    /**
     * Theme scope for the whole document. Set on `<body>` rather than on a wrapper so that
     * portalled popups — which render as children of `<body>` — inherit it, and so the page
     * ground itself is painted. Scoping it lower left `<body>` on the light `:root` palette,
     * which showed as a white band whenever a popup grew the document past the viewport.
     */
    surface?: 'marketing';
  }
}

/**
 * The session resolved by `routes/_middleware.ts`. Present on every request, `null` when the
 * visitor is anonymous — never absent, so a handler cannot forget to check it.
 */
declare module 'hono' {
  interface ContextVariableMap {
    user: import('@/lib/auth/types').SessionUser | null;
  }
}

export {};
