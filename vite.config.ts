import build from '@hono/vite-build/bun';
import adapter from '@hono/vite-dev-server/bun';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import honox from 'honox/vite';
import { defineConfig, loadEnv } from 'vite';

const srcDir = new URL('./src/', import.meta.url).pathname;

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const { NODE_ENV: _buildModeIsViteOwned, ...runtimeEnv } = env;
  Object.assign(process.env, runtimeEnv);
  const serverPort = Number(env.PORT ?? 3000);
  const allowedHosts = (env.ALLOWED_HOSTS ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  return {
    plugins: [
      honox({
        entry: './src/server.ts',
        devServer: { adapter },
        islandComponents: { islandDir: '/src/islands', reactApiImportSource: 'react' },
        client: {
          input: ['/src/client.ts', '/src/style.css'],
          jsxImportSource: 'react',
        },
      }),
      react(),
      tailwindcss(),
      build({ entry: './src/server.ts' }),
    ],
    resolve: {
      alias: { '@': srcDir },
    },
    publicDir: './src/public',
    /*
     * Dev only. Vite's SSR runner loads React's CJS entry in an ESM context and dies with
     * `module is not defined`; externalising hands it to Node's interop instead. Not applied to
     * the build, where `@hono/vite-build` must inline React to keep `dist/index.js` runnable
     * without node_modules.
     */
    ...(command === 'serve'
      ? {
          ssr: {
            external: [
              'react',
              'react-dom',
              'react-dom/server',
              'react/jsx-runtime',
              'react/jsx-dev-runtime',
              'use-sync-external-store',
              'scheduler',
              // Same failure, different package: `gel` is CJS-only (no `module`, no
              // `exports`), so inlining it into an ESM SSR module dies with
              // `exports is not defined`. The production build inlines it fine.
              'gel',
            ],
          },
        }
      : {}),
    server: {
      port: Number.isFinite(serverPort) ? serverPort : 3000,
      host: env.HOST ?? 'localhost',
      ...(allowedHosts.length > 0 ? { allowedHosts } : {}),
    },
    /*
     * Stable client filenames. HonoX's manifest-aware <Link>/<Script> are hono/jsx components
     * and cannot render inside the React renderer, so the renderer references assets by a
     * fixed path and busts caches with the app version instead of a content hash.
     */
    ...(mode === 'client'
      ? {
          build: {
            rollupOptions: {
              output: {
                entryFileNames: 'static/[name].js',
                chunkFileNames: 'static/[name]-[hash].js',
                assetFileNames: 'static/[name][extname]',
              },
            },
          },
        }
      : {}),
  };
});
