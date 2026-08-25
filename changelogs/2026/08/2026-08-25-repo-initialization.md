# Initialize the repository, toolchain, database schema files, and app shell

- **Date:** 2026-08-25
- **Type:** feat
- **Scope:** `package.json`, `biome.json`, `tsconfig.json`, `vite.config.ts`, `app`, `dbschema`, `configs`, `ROADMAP.md`

## Summary
Turned the documentation-only repository into a running application: Bun + HonoX + React
islands + Tailwind v4, Biome and TypeScript gates both green, the ESDL schema emitted as real
`dbschema/` files, and an SSR shell that serves and enforces viewport discipline.

## Why
Nothing in the repository could be verified. Every prior claim about the schema, the config,
or the architecture was unexecuted prose. The toolchain had to exist before anything else
could be trusted, and three decisions came out of making it actually run rather than out of
planning:

- **The AI work was started out of sequence and has been stood down.** The vision pipeline
  stages proposals against a graph and the agent answers kinship questions — neither has
  anything to operate on until the graph and relation engine exist. It is now Phase 3 in
  `ROADMAP.md`, with the already-written modules listed as parked.
- **`configs/env.ts` was deleted.** The hand-rolled readers were mostly pass-throughs
  (`str(key, fallback)` was `read(key) ?? fallback`), and each threw on the first bad
  variable, so a misconfigured deployment surfaced its problems one boot at a time.
- **TypeScript had to be pinned to 5.x.** `bun add` resolved `typescript@7.0.2`, the native
  compiler, and HonoX's island transformer depends transitively on
  `@typescript-eslint/typescript-estree`, which crashes against it
  (`Cannot read properties of undefined (reading 'Cjs')`). The build fails outright on TS 7.

## What changed
- **Dependencies installed** — runtime: `hono` 4.13.4, `honox` 0.1.61, `@hono/react-renderer`
  1.0.1, `react`/`react-dom` 19.2.8, `@xyflow/react` 12.11.3, `motion` 13.1.1, `edgedb` 2.0.1,
  `zod` 4.4.3, `es-toolkit` 1.51.0. Dev: `@biomejs/biome` 2.5.10, `vite` 8.2.2,
  `@hono/vite-build`, `@hono/vite-dev-server`, `tailwindcss` + `@tailwindcss/vite` 4.3.3,
  `typescript` ^5, `@types/bun`, `@types/react`, `@types/react-dom`.
- **`package.json`** — `dev`, `build`, `start`, `check`, `check:fix`, `typecheck`, `test`,
  `db:create`, `db:migrate`. `start` is `cd dist && bun run index.js`, because the static
  middleware resolves assets relative to the bundle directory.
- **`biome.json`** — 96-column, single quotes, `noExplicitAny` and `noNonNullAssertion` as
  errors, `tailwindDirectives` enabled in the CSS parser, import organisation on.
- **`tsconfig.json`** — strict, plus `noUncheckedIndexedAccess`, `noImplicitOverride`,
  `verbatimModuleSyntax`, `isolatedModules`, `jsxImportSource: react`.
- **`vite.config.ts`** — HonoX with the Bun dev-server adapter and Bun build target, React as
  the island JSX source, Tailwind v4 plugin, client input `['/app/client.ts', '/app/style.css']`.
- **`app/`** — `server.ts`, `client.ts` (React `hydrateRoot`, typed via `createClient<ReactElement>`),
  `routes/_renderer.tsx`, `routes/_middleware.ts`, `routes/index.tsx`,
  `routes/t/[treeId]/index.tsx`, `components/AppShell.tsx`, `style.css`, `global.d.ts`.
- **`AppShell`** — the single layout primitive enforcing viewport discipline: fixed-height flex
  column, `shrink-0` chrome, exactly one `min-h-0` scrollable region. Pages compose it rather
  than re-deriving the rule.
- **`dbschema/*.esdl`** — the five files are **extracted programmatically from `SCHEMA.md` §7**
  rather than retyped, so the two cannot drift. 444 lines across `common`, `identity`, `graph`,
  `drafts`, `agent`.
- **`configs/index.ts`** — rewritten around a single Zod v4 `EnvSchema`. `z.coerce.number()`,
  `z.stringbool()`, `z.url()`, and `.default()` replace the hand-rolled readers; `safeParse`
  reports **every** invalid variable in one aggregated error. Empty-string variables are
  filtered out before parsing, because `z.coerce.number()` turns `PORT=""` into `0`.
- **`configs/env.ts` deleted.** `configs/` no longer imports from `lib/`.
- **`.env.example`**, **`.gitignore`**, **`ROADMAP.md`** added.
- **Fixes found by making it run:**
  - `_renderer.tsx` referenced `/static/style.css` and `/static/client.js` while the build
    emitted content-hashed filenames, so both 404'd. HonoX's manifest-aware `<Link>`/`<Script>`
    are `hono/jsx` components and **cannot render inside the React renderer** (`Child[]` is not
    a `ReactNode` — it fails typecheck). Resolved by pinning stable client filenames in the
    client-mode Vite build and busting caches with `?v=${config.app.version}` instead of a
    content hash.
  - The production server served no static assets at all. Added `routes/_middleware.ts` with
    `serveStatic` from `hono/bun`, active in production only.
  - `lib/vault/seal.ts` indexed `parts[1]`/`parts[2]` unchecked and used `Uint8Array` where
    `BufferSource` needs `Uint8Array<ArrayBuffer>`. Both were real type holes under
    `noUncheckedIndexedAccess`.

## Action required
- **Run `edgedb project init` then `bun run db:create`.** The schema still has not been through
  a migration; the three risky declarations in `SCHEMA.md` §9 remain unresolved.
- **The `edgedb` npm package is a deprecation shim** — its own description reads "This package
  has been renamed to gel." Decide before writing query code whether to stay on EdgeDB 5 with
  `.esdl` (as `SCHEMA.md` targets) or move to `gel`. This is a fork worth settling deliberately.
- **Client assets are versioned, not content-hashed.** `?v=` from `config.app.version` means
  a client change without a version bump serves stale assets. Bump `version` on every client
  change, or switch to a manifest lookup once the renderer needs one anyway.
- **`bunx shadcn@latest init --preset b6WyDtdWcs`.** `app/style.css` currently carries a
  placeholder token layer using the variable names shadcn expects, so the swap is drop-in.
- **Do not add dependencies to TypeScript 7.** Keep the `^5` pin until HonoX's transitive
  `@typescript-eslint/typescript-estree` supports the native compiler.
- **`bun test` hits the network.** `lib/ai/ai.test.ts` calls the live OpenRouter catalog. Gate
  those three tests behind an env flag before CI exists.
- **`lib/ai/` and `lib/vault/` are parked and imported by nothing.** They are listed in
  `ROADMAP.md` Phase 3. Delete them if you would rather start that phase clean.
- No environment variables are required to run `bun run dev`.

## Verification
Every command below was run in this repository:

- `bun install` — 119 + 35 + 1 packages, lockfile written.
- `bun run check` — `Checked 23 files. No fixes applied.` Exit 0.
- `bun run typecheck` — `tsc --noEmit`, no output. Exit 0.
- `bun test` — **20 pass, 0 fail**, 876 assertions, across `lib/ai/ai.test.ts`. Includes live
  calls to the OpenRouter catalog API asserting > 100 models, non-empty free/vision/structured
  subsets, and cache-hit identity.
- `bun run build` — after `rm -rf dist`: `dist/static/style.css` (9.13 kB),
  `dist/static/client.js` (18.28 kB) plus code-split chunks, and `dist/index.js` (659 kB). Exit 0.
- **Served the production build and hit it over HTTP** (`cd dist && bun run index.js`):
  `GET /` → 200, head references `/static/style.css?v=0.0.1` and `/static/client.js?v=0.0.1`;
  `GET /static/style.css?v=0.0.1` → 200, 9,139 bytes;
  `GET /static/client.js?v=0.0.1` → 200, 18,281 bytes;
  `GET /t/demo` → 200 rendering the route param (`Tree demo`).
  Two bugs were found only by doing this — the missing static middleware and the asset-name
  mismatch — and both were fixed and re-verified.
- `dbschema/*.esdl` extraction reported 60 + 107 + 164 + 77 + 36 lines written.
- **Not run:** `edgedb project init`, `edgedb migration create`, `edgedb migrate` — no instance
  is provisioned. The schema remains unvalidated by the database.
- **Not verified:** `bun run dev` (Vite dev server) was not started; only the production build
  was exercised end to end.
