# Validate the schema against a real Gel server and land the first migration

- **Date:** 2026-08-25
- **Type:** fix
- **Scope:** `dbschema/*.gel`, `dbschema/migrations/`, `SCHEMA.md`, `ROADMAP.md`, `CLAUDE.md`

## Summary
The schema had never been near a database. It is now compiled and applied on Gel 7, producing
`dbschema/migrations/00001-m1d7lyp.edgeql` — 16 object types and 76 access policies. Four
declarations had to change to make it compile. The living-people privacy rule was tested
rather than assumed.

## Why
`dbschema/*.gel` was generated from `SCHEMA.md` §7 and shipped unvalidated; `SCHEMA.md` §9
said as much and flagged three declarations as risky. Compiling it found that **one of those
three was genuinely broken and the other two were fine**, and turned up **three further
errors nobody had predicted**. None of them were findable by reading.

No Gel CLI is installed on the host and none was installed. The `geldata/gel:7` image already
ships the CLI, and `docker-compose.yml` already declares that service, so validation ran
inside a throwaway container against the mounted schema and the container was removed
afterwards. Nothing was added to the machine and no compose service was started.

## What changed
Four fixes to `dbschema/`, each forced by a compiler error:

1. **`create` is a reserved keyword.** `enum<unresolved, create, merge, ignore>` was rejected
   outright. The member is now `create_new`; backticking it would have spread into every
   query that ever touches a draft resolution.
2. **Thirteen access policies returned an empty set instead of a boolean.** Every policy of
   the form `global current_user in <set>` is `{}` for an anonymous request, and a policy must
   yield `bool`. They now read `((global current_user in …) ?? false)`, across `drafts`,
   `graph` and `identity`. The `?=` policies were already correct and were left alone.
3. **`constraint expression on (count(.partners) >= 2)` is impossible.** Constraints cannot
   use SET OF functions. This is fallback 1 from `SCHEMA.md` §9, now confirmed and applied.
4. **`not (__subject__ in __subject__.parents)` is impossible, and so is the obvious
   workaround.** `in` is a SET OF operator, so it fails on the type; moving it onto the
   `parents` link fails too because constraints reject `__source__`. The rule is unexpressible
   in Gel 7.

The two declarations flagged as risky that turned out to be **fine**: `__source__` inside a
computed link's filter, and `ext::pg_trgm::gin` over a computed property. Both compile and
apply.

Docs brought in line with reality:

- **`SCHEMA.md` §9** rewritten from "Unverified declarations" to the actual verdicts, including
  the three errors that were never predicted.
- **`SCHEMA.md` §7 regenerated from `dbschema/`** rather than the other way round, because the
  files are the version that provably compiles. The "verbatim copy" invariant is checked and
  holds for all five modules.
- **`.esdl` and "EdgeDB 5.x" removed** from `SCHEMA.md`, `ROADMAP.md` and `CLAUDE.md`. The
  project moved to Gel 7 and `.gel` some time ago; the docs still described the old target and
  the retired `edgedb` CLI.

## Action required
- **Two rules now belong to the application, not the database.** `lib/db/mutations/guards.ts`
  must enforce that a `Relationship` links at least two people, and that a `Person` is never
  their own parent. Neither is expressible as a constraint in Gel 7. Both are marked
  `NOT ENFORCED HERE` at their old sites in the schema.
- **The Gel CLI is not installed on this machine.** `bun run db:create` and `bun run db:migrate`
  will fail until it is, or until they are run inside the `gel` service.
- **Deployment applies migrations explicitly.** `docker-compose.yml` sets
  `GEL_DOCKER_APPLY_MIGRATIONS=never`, so a fresh environment needs `bun run db:migrate` before
  the app can read anything.
- **No client yet.** `lib/db/client.ts` does not exist, so `checkDatabase()` in
  `lib/readiness.ts` still reports `unconfigured` and `/status` will show the database as
  unconfigured even against a healthy server.

## Verification
Every command below was run in this repository.

- **Schema compiles**: `gel migration create --schema-dir /schema --non-interactive` inside
  `geldata/gel:7`, after four rounds of fixing the errors above. Output:
  `dbschema/migrations/00001-m1d7lyp.edgeql`, 19,611 bytes.
- **Migration applies**: `gel migrate` → `... parsed` / `... applied`.
- **Shape of the applied schema**: 16 object types under `default::`, **76 access policies**,
  and `living_people_are_hidden_from_the_public` present with action `Deny`.
- **The privacy rule was tested, not assumed.** One public tree holding a living and a deceased
  person, read twice:
  - as the owner, with `current_user_id` set → both people returned;
  - anonymously, with no global → **only the deceased person returned**.
  An insert without the global was correctly rejected with `AccessPolicyError`.
- **`SCHEMA.md` §7 against `dbschema/`**: extracted and diffed per module, all five in sync.
- `bun run check`, `bun run typecheck`, `bun test` — unchanged and green (75 pass, 0 fail).
  The schema change touches no TypeScript.
- **Container removed**: `docker rm -f relatree-gel-check`, confirmed no containers left.
- **Not verified**: the app has never connected to Gel, because there is no client. The
  migration is proven to apply to an empty Gel 7 instance and nothing more.
