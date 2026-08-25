# Self-hosting Gel on Coolify

Gel Cloud is unavailable to us, so the database is self-hosted. This is the whole runbook.

## Why Gel and not EdgeDB

They are the same product. EdgeDB was renamed to Gel; the `edgedb` npm package now describes
itself as *"This package has been renamed to gel."* Since we are provisioning a fresh instance
there is no migration cost, so the repo targets current Gel 7:

| Was | Now |
| --- | --- |
| `edgedb` npm client | `gel` |
| `edgedb` CLI | `gel` |
| `dbschema/*.esdl` | `dbschema/*.gel` |
| `edgedb.toml` | `gel.toml` |
| `EDGEDB_*` env vars | `GEL_*` |

SDL syntax is unchanged, so `SCHEMA.md` §7 carried over as-is.

---

## 1. Deploy the server

In Coolify: **New Resource → Docker Compose**, point it at `deploy/gel/docker-compose.yml`.

Set one environment variable in the Coolify UI:

```
GEL_SERVER_PASSWORD=<openssl rand -base64 36>
```

Deploy. First boot takes ~30–60s while it initialises the data directory and generates a
self-signed certificate.

**Gel is not HTTP.** It speaks a binary protocol over TLS on port 5656, so Coolify's Traefik
proxy cannot route it and there is no point giving it a domain. Either keep it on the internal
Docker network and reach it as `gel:5656`, or publish 5656 and firewall it.

## 2. Grab the CA certificate

Self-signed means clients must either pin the CA or disable verification. Pinning is better:

```bash
docker exec <container> cat /var/lib/gel/data/edbtlscert.pem
```

Store the contents as `GEL_TLS_CA` in the app's environment. Only fall back to
`GEL_CLIENT_TLS_SECURITY=insecure` for local experimentation — it disables verification
entirely, which on a published port means anyone able to MITM the connection can read
everything in the graph.

## 3. Point the app at it

```
GEL_DSN=gel://admin:<password>@<host>:5656
GEL_TLS_CA=<contents of edbtlscert.pem>
```

When the app runs in the same Coolify stack, `<host>` is `gel`. Nothing needs publishing.

## 4. Apply the schema

Migrations are **never** applied by the container — `GEL_DOCKER_APPLY_MIGRATIONS: never` — so a
restart cannot silently mutate the schema. Run them deliberately:

```bash
bun run db:create    # gel migration create  — authors a migration from dbschema/*.gel
bun run db:migrate   # gel migrate           — applies pending migrations
```

Against the remote instance, export `GEL_DSN` and `GEL_TLS_CA` first. Against a local
instance, `gel project init` links the directory and the CLI resolves it from `gel.toml`.

The first `gel migration create` is also where the three unverified declarations in
`SCHEMA.md` §9 get settled — expect it to reject at least one and consult the fallbacks there.

## 5. Verify

```bash
gel query 'select 1'                      # connectivity
curl -fsSk https://<host>:5656/server/status/ready   # readiness, matches the compose healthcheck
```

The app's own `/api/health/ready` reports the database dependency once `lib/db/client.ts`
lands; today it correctly reports `unconfigured`.

---

## Backups

Not configured. The named volume `gel-data` holds everything, so a Coolify volume backup is
the minimum. `gel dump` / `gel restore` give portable logical backups and should be on a
schedule before any real family data exists — this is genealogy, the one dataset users cannot
reconstruct.

## Alternative: external Postgres

`GEL_SERVER_BACKEND_DSN` points Gel at an existing Postgres cluster instead of its bundled
one, which is worth it if you already run managed Postgres with backups. It is mutually
exclusive with `GEL_SERVER_DATADIR`. Not used here — the bundled server is one less moving
part while the schema is still churning.
