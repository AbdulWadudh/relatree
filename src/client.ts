import { createClient } from 'honox/client';
import type { ReactElement } from 'react';
import { initObservability, readRumConfig } from '@/lib/observability/rum';

// Before hydration, so page-load timing and any hydration error are captured.
const rumConfig = readRumConfig();
if (rumConfig !== null) {
  initObservability(rumConfig);
}

createClient<ReactElement>({
  /*
   * HonoX hardcodes `import.meta.glob('/app/islands/**')` in its client defaults, exactly as
   * it does for ROUTES in server.ts, and Vite can only analyse that glob statically. With the
   * islands under `/src`, the default matches nothing and every island silently ships without
   * its JavaScript: hydration never runs and no error is raised. Keep in sync with
   * `islandComponents.islandDir` in vite.config.ts.
   */
  ISLAND_FILES: import.meta.glob('/src/islands/**/*.tsx'),
  hydrate: async (elem, root) => {
    const { hydrateRoot } = await import('react-dom/client');
    hydrateRoot(root, elem);
  },
  createElement: async (type, props) => {
    const { createElement } = await import('react');
    return createElement(type, props);
  },
});
