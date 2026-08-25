# Wire the Gel client and make the database actually operational

- **Date:** 2026-08-25
- **Type:** feat
- **Scope:** `src/lib/db/client.ts`, `src/lib/readiness.ts`, `vite.config.ts`, `.env`

## Summary
`/status` reported the database as **Not configured** on every environment. It now reports
**Operational**, backed by a real `select 1` against a migrated Gel 7 instance, on both the
dev server and the production build.

## Why
Three separate faults, each of which alone was enough to keep the database dark:

1. **`.env` used the retired EdgeDB variable names.** It set `EDGEDB_DSN`, `EDGEDB_INSTANCE`,
   `EDGEDB_SECRET_KEY`, `EDGEDB_CLIENT_*`, while `configs/index.ts` reads `GEL_*`. Nothing
   the file said about the database was ever seen. The values were empty anyway, so even
   renaming them would not have connected to anything.
2. **There was no client.** `checkDatabase()` in `readiness.ts` was a stub that returned
   `unconfigured` unconditionally, with a comment saying it would be replaced when the client
   landed. It never landed.
3. **Nothing reachable to connect to.** `docker-compose.yml` publishes no ports, so
   `relatree-gel-1` is reachable only from inside the compose network, and its database is
   empty regardless (`GEL_DOCKER_APPLY_MIGRATIONS=never`, 0 migrations, 0 types).

## What changed
- **`src/lib/db/client.ts`** — the process-wide Gel client. Created lazily, so importing the
  module opens no socket and a deployment with no database still boots and serves
  `/api/health`. `ping()` round-trips `select 1` and **returns an error as a value**: a
  readiness probe that throws turns a degraded dependency into a broken endpoint.
  `isConfigured()` distinguishes "not set up" from "down", which are different states on the
  status page and to a monitor.
- **Bounded the probe.** The first working version reported `down` correctly but took
  **30 seconds** to do it, because the driver retries an unreachable server for 30s by
  default. That is precisely the "diagnostic becomes an outage" failure `health.ts` warns
  about. `waitUntilAvailable` is now 1s, and `ping()` additionally races the query against a
  2s deadline, because connection retries and a hung query are two different stalls and
  neither cap alone covers both.
- **`src/lib/readiness.ts`** — `checkDatabase()` now calls `ping()` and reports `ok` with a
  real latency, `down` with the driver's message, or `unconfigured` when no DSN is set.
- **`.env`** — the `EDGEDB_*` block replaced with `GEL_*`, pointing at a local dev instance.
  Gitignored, as before.
- **`vite.config.ts`** — `'gel'` added to the dev-only `ssr.external` array. The package is
  CJS-only (no `module`, no `exports`, `"type": "commonjs"`), so Vite's SSR runner cannot
  inline it and dies with `exports is not defined`. This is the same failure the array already
  documents for React, and it does not affect the production build, which inlines `gel`
  successfully.

### Local development instance
The compose stack cannot serve host-run development, so local work uses a dedicated container
published on loopback only:

```
docker run -d --name relatree-gel-dev -p 127.0.0.1:5656:5656 \
  -e GEL_SERVER_PASSWORD=relatree_dev_local \
  -e GEL_SERVER_TLS_CERT_MODE=generate_self_signed \
  -v relatree-gel-dev-data:/var/lib/gel/data geldata/gel:7
```

It is bound to `127.0.0.1`, uses a self-signed certificate (hence
`GEL_CLIENT_TLS_SECURITY=insecure` in `.env`), and holds migration `00001`. It is a
development convenience, not part of the deployed topology.

## Action required
- **`relatree-gel-1`, the compose database, is still empty.** Deliberately left alone. Run
  `bun run db:migrate` against it before the compose app can read anything.
- **The dev instance password is in `.env` in plaintext.** It is loopback-only and disposable,
  but it is a real credential in a real file; do not reuse it anywhere.
- **`lib/db/mutations/guards.ts` still owes two rules** the schema cannot express. See the
  first-migration entry.
- **No queries exist yet.** The client is wired for health only; `lib/db/queries/*` and
  `lib/db/mutations/*` are still empty, so nothing sets `current_user_id` in a session.

## Verification
Every command below was run in this repository.

- **Production build**: `GET /api/health/ready` → **HTTP 200**,
  `"database":{"status":"ok","latencyMs":25}`.
- **Dev server** (`bun run dev`), after the `ssr.external` fix: `GET /api/health/ready` →
  **HTTP 200**, `"database":{"status":"ok","latencyMs":2}`. Before the fix it returned a Vite
  error page: `exports is not defined at node_modules/gel/dist/index.node.js:45`.
- **`/status` renders it**: "All systems operational", Database **Operational · 6 ms**,
  Telemetry Operational · 25 ms. Screenshot in the build shots directory.
- **All routes on dev**: `/`, `/privacy`, `/terms`, `/status`, `/t/demo`, `/api/health`,
  `/api/health/ready` → all **200**.
- **Instance state**: 1 migration, 16 object types.
- `bun run check` (72 files), `bun run typecheck`, `bun test` (75 pass, 0 fail),
  `bun run build` — all green.
- **Failure path exercised for real**, by stopping the database mid-request:
  `/api/health/ready` → **HTTP 503** in **1.12s**, `"database":{"status":"down","detail":
  "network error: … ECONNREFUSED 127.0.0.1:5656"}`. Liveness `/api/health` and `/` both stayed
  **200**, which is the point of separating them. Restarting the container recovered with no
  intervention. Before the timeout fix the same request took **30.0s**.
- **Not verified**: behaviour against a database that accepts the connection then stops
  answering. The 2s query deadline covers it in code but was not reproduced.
