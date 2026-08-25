# Authentication, sessions, and the first write path

- **Date:** 2026-08-25
- **Type:** feat
- **Scope:** `dbschema/`, `src/lib/auth/`, `src/lib/db/`, `src/routes/api/v1/auth/`, `src/configs`, `SCHEMA.md`

## Summary
The application can now sign a user in — by password or by Google — hold a session, and write to
the graph through a policy-scoped client. `bun test` covers it with 126 tests, 24 of which run
against a real Gel 7 instance. Three schema faults were found by running the code rather than by
reading it, and are fixed in migrations `00002` and `00003`.

## Why
Phase 1's exit criterion is "a signed-in user can create a tree and add a person, persisted in
EdgeDB". Before this change the app had never read or written a single row: `select 1` in a
health probe was the only query in the repo, there was no `lib/auth`, no `lib/db/queries`, no
`lib/db/mutations`, and `_middleware.ts` served static assets and nothing else. Every access
policy in the schema keys off `global current_user_id`, and nothing anywhere set it.

Google sign-in was chosen over email verification, so `User.password_hash` had to stop being
required — a Google-only account has no password.

## What changed

### Schema — migrations `00002` and `00003`
- **`00002`** — `OAuthProvider` enum; `OAuthIdentity` type (`exclusive on ((.provider, .subject))`,
  no access policies, joining `User`, `Session` and `Invite` as privileged per SCHEMA.md §6.2);
  `User.password_hash` becomes optional; `User.identities` backlink.
- **`00003`** — two faults found by exercising the schema:
  - **`Person.display_name` appended a trailing space** to everyone without a family name.
    `??` binds tighter than `++` in EdgeQL, so `' ' ++ .family_name ?? ''` parsed as
    `' ' ++ (.family_name ?? '')` and produced `'Kabir '`. Now `((' ' ++ .family_name) ?? '')`.
  - **`Person.parents` had no `on target delete` clause**, so it defaulted to `restrict`. Because
    deleting a `Tree` cascades to its people, any tree containing a single parentage edge was
    undeletable. Now `allow`: children lose the parent from their set.
- `SCHEMA.md` §1, §4, §6.2, §7.1, §7.2, §7.3 and §8 brought back in sync, per its own sync rule.

### `lib/auth`
`password.ts` (argon2id via `Bun.password`), `tokens.ts` (32-byte tokens, SHA-256, PKCE
challenge, timing-safe compare), `session.ts` (issue / resolve / revoke / sweep), `users.ts`,
`identities.ts`, `google.ts`, `cookie.ts`, `form.ts`, `types.ts`. Every failure is a typed value,
never a throw across the SSR boundary.

Three decisions worth keeping:
- **Account linking requires a provider-verified address.** Linking an unverified Google address
  to an existing password account is a complete authentication bypass, not a convenience.
- **Sign-in failures are deliberately coarse.** "No such email" and "wrong password" both return
  `invalid_credentials`, and the argon2 comparison runs even when no row was found, so the
  endpoint is not an account-enumeration oracle.
- **No OAuth SDK.** The authorization-code flow is two `fetch` calls plus Web Crypto. The ID
  token is never parsed: the profile comes from the userinfo endpoint, reached with a token
  Google handed us over TLS in exchange for the client secret, so JWKS verification would add a
  key-rotation dependency for no security gain.

### `lib/db`
- `scoped.ts` — `scopedClient(userId)` (`withGlobals({ current_user_id })`) and
  `privilegedClient()`, the globals-free client that only `lib/auth` may use.
- `mutations/guards.ts` — the two rules Gel 7 provably cannot express: ancestry acyclicity at
  unbounded depth, and at most two biological parents. Plus chronological sanity as a **warning**.
- `mutations/tree.ts`, `mutations/person.ts`, `mutations/types.ts`, `queries/trees.ts`.

Two driver behaviours that are runtime errors rather than type errors, both now handled and
commented at the call site: `cal::local_date` binds a `LocalDate` instance and rejects a string;
and `LocalDate` throws on `<`/`>=` rather than coercing, so date comparison derives an ordinal.

A link property is only in scope while its link is being traversed — `filter @parentage = …` is
rejected both as a path filter and inside a shape on Gel 7 — so the biological-parent count is
taken from a `parents: { id, @parentage }` shape and counted in TypeScript.

### Routes and config
`/api/v1/auth/{signin,signup,signout}`, `/api/v1/auth/google` and
`/api/v1/auth/google/callback` (the URI registered in the Google console). `_middleware.ts` now
resolves the session cookie on every request and sets `user` unconditionally — `null` when
anonymous — so a handler can never mistake "middleware did not run" for "nobody is signed in".
`GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI` are optional in
`configs/index.ts`, so the app still boots and reports Google sign-in as unconfigured.

`lib/observability/server-logger.ts` finally instantiates the `Logger` that has existed unused
since Phase 1 began; the OAuth callback logs exchange failures, because an unlogged
`redirect_uri_mismatch` is the hardest failure in this flow to diagnose.

## Action required
- **`/api/v1/` is a new convention.** Health probes stay unversioned (infrastructure, not product
  API); all new product endpoints are versioned. ARCHITECTURE.md §5 still specs Phase 2's
  neighbourhood routes without a version and needs updating when they land.
- **Partly addressed since.** `/signin` landed in the same session — see the sign-in entry — so
  the password and session paths are now exercised through a browser. `/signup` and `/trees` still
  do not exist, so Phase 1's exit criterion is still proven only by integration test.
- **`relatree-gel-1` (the compose database) is still empty** — zero migrations. Untouched
  deliberately; `00001`–`00003` are applied to the dev instance only.
- **The Gel CLI is still not installed on the host.** Migrations `00002` and `00003` were created
  and applied through a throwaway `geldata/gel:7` container, the same pattern as `00001`.
- **`config.app.version` is still `0.0.1`** and `src/configs/index.ts` is now 284 lines, past the
  250-line "split it" threshold. Both are outstanding.

## Verification
Every command below was run in this repository.

- `bun run check` — `Checked 108 files. No fixes applied.` Exit 0.
- `bun run typecheck` — `tsc --noEmit`, no output. Exit 0.
- `bun test` — **126 pass, 0 fail**, 1531 assertions across 10 files.
- `bun run build` — client and SSR environments both built.
- **Migrations applied for real**: `00002` → `... parsed / ... applied`; `00003` likewise.
  Instance state afterwards: **3 migrations, 17 object types**, `OAuthIdentity` present.
- **24 of the tests run against the live Gel instance**, and are `describe.skip`ped when no
  database is configured so the pure suite stays runnable without one. They cover: password
  sign-up and sign-in; email normalisation and the duplicate-address path; session issue,
  resolve and revoke; Google identity creation, reuse on second sign-in, linking to an existing
  password account, and **refusal to link an unverified address**; tree and person creation;
  cross-user isolation; anonymous write refusal; and all four guards.
- **Access policies were exercised, not assumed.** A second signed-in user sees an empty tree
  list, an empty person list, and has their insert declined. An anonymous client is refused.
- **Every test row is removed afterwards**: the dev instance reports
  `{"users": 0, "sessions": 0, "identities": 0}` after the suite.
- **The two schema faults were reproduced before being fixed** — `'Kabir '` with a trailing
  space, and `deletion of default::Person … is prohibited by link target policy` — and the
  EdgeQL precedence was confirmed directly:
  `{"current": "Kabir ", "fixed": "Kabir"}`.
- **Not verified:** the Google flow end to end against Google's servers. The code exchange and
  userinfo call have never run against the live provider; `resolveProviderIdentity` is tested
  with synthesised profiles. This needs a browser pass once the sign-in page exists.
