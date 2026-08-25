/**
 * Declaration merging for the renderer's per-page props. Anything a route may pass as the
 * second argument to `c.render()` must be declared here.
 */
declare module '@hono/react-renderer' {
  interface Props {
    title?: string;
  }
}

export {};
