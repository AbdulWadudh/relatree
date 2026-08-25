# Relatree — Roadmap

Phases are sequential. Each ships something usable; nothing in a later phase is started
before its phase opens. Status legend: **done** · **in progress** · **next** · **planned**.

---

## Phase 0 — Documentation & schema design · **done**

| Item | Status |
| --- | --- |
| `ARCHITECTURE.md`, `CLAUDE.md`, `SCHEMA.md` | done |
| Changelog convention under `changelogs/YYYY/MM/` | done |
| `ROADMAP.md` (this file) | done |
| `TRD.md` — API contracts, EdgeQL text, GEDCOM mapping | **next** |

---

## Phase 1 — Foundation · **in progress**

Repo, toolchain, database, and the app shell. Nothing product-facing beyond a served page.

| Item | Status |
| --- | --- |
| `package.json`, Bun scripts, `bun.lock` | done |
| Biome config; `bun run check` green | done |
| `tsconfig.json` strict + `noUncheckedIndexedAccess`; `bun run typecheck` green | done |
| Vite + HonoX + React islands + Tailwind v4; `bun run build` green | done |
| `app/server.ts`, `app/client.ts`, `_renderer.tsx`, static-asset middleware | done |
| `AppShell` enforcing viewport discipline | done |
| Everything under `src/` (except `changelogs/`, `dbschema/`, root tool configs) | done |
| `/api/health` (liveness) + `/api/health/ready` (readiness, 503 when down) | done |
| OpenObserve logging + RUM (`src/lib/observability/`), env-gated | done |
| `dbschema/*.gel` generated from `SCHEMA.md` | done |
| Schema compiles and migrates on Gel 7; `dbschema/migrations/00001` applied | done |
| **`edgedb project init` + first migration** | **next** |
| Resolve the three unverified declarations in `SCHEMA.md` §9 | next |
| `shadcn init --preset b6WyDtdWcs` (+ `--rtl`); real token layer in `src/app/style.css` | done |
| `lib/db/client.ts` — request-scoped client, `current_user_id` global | next |
| `lib/auth` — `Bun.password`, session issue/verify, `_middleware` wiring | planned |
| Sign up / sign in / sign out routes | planned |
| Seed script: one tree, three generations, for canvas development | planned |

**Exit criterion:** a signed-in user can create a tree and add a person, persisted in EdgeDB.

---

## Phase 2 — Canvas & relation engine · **planned**

| Item | Notes |
| --- | --- |
| `lib/layout/generational.ts` | deterministic, pure, no external layout dependency |
| `FamilyCanvas.tsx` island | the only owner of canvas state |
| `PersonNode.tsx` | photo, name, relation tag, computed age |
| `focus-bus` | typed `EventTarget`; islands are separate React roots |
| `fetchNeighbourhood` EdgeQL | bounded per-level expansion, radius ≤ 3 |
| Expand-all safeguard | `expand-preview` aggregate → Motion.dev confirm modal |
| `lib/relations` | bidirectional BFS → `KinshipVector` → locale table |
| `lib/relations/age.ts` | client-side; see ARCHITECTURE.md §6.4 for why not a DB computed |
| Relation path popover | `You → Mother → Brother → Son`, each hop a focus link |
| Inspector bottom sheet | three snap points, sheet body is the only scroll container |

**Exit criterion:** changing the focal person recomputes every visible label with no refetch.

---

## Phase 3 — AI: vision & Graph-RAG · **planned**

**Do not start before Phase 2's exit criterion is met.** The vision pipeline stages proposals
against a graph, and the agent answers questions about kinship — neither has anything to work
on until the graph and the relation engine exist.

Some of this landed early and is currently **parked, unwired, and imported by nothing**:

| Parked module | State |
| --- | --- |
| `lib/ai/types.ts` | provider, capability, and catalog types |
| `lib/ai/parse.ts` | defensive narrowing for provider JSON |
| `lib/ai/providers/openrouter.ts` | catalog fetch + capability mapping; verified against the live API |
| `lib/ai/providers/gemini.ts` | catalog fetch + pagination; capability inference is a documented heuristic |
| `lib/ai/catalog.ts` | TTL cache, request coalescing, per-key partitioning |
| `lib/ai/search.ts` | model search: all-terms-match filter, weighted ranking |
| `lib/ai/credentials.ts` | BYOK verify → seal → capability gate |
| `lib/vault/seal.ts` | AES-256-GCM via Web Crypto |
| `lib/ai/ai.test.ts` | 20 tests, passing |

When Phase 3 opens, that code is the starting point — but re-read it first, because provider
APIs will have moved. Still to build:

| Item | Notes |
| --- | --- |
| `AiCredential` type in the schema | BYOK keys sealed at rest; requires `RELATREE_VAULT_KEY` |
| Settings island: provider + key + searchable model picker | debounce the search input (`es-toolkit`) |
| `lib/ai/chat.ts` | the actual completion call; nothing calls a model today |
| Rate-limit queue | free tier is 20 rpm / 50 rpd; see ARCHITECTURE.md §8.1 |
| Upload + HEIC → JPEG transcode | providers accept PNG/JPEG/WebP/GIF only |
| `DraftTree` staging + entity resolution scoring | deterministic, not a model judgement |
| `DraftReviewPanel` island | commit blocked while any row is `unresolved` |
| Agent tool loop | tools validate their own arguments; ids outside the tree rejected |

**Open question to settle before committing to a provider:** whether any free-tier model
extracts a hand-drawn family tree accurately enough to be worth reviewing. Benchmark against
real sketches first.

---

## Phase 4 — Sharing, GEDCOM & viral loop · **planned**

| Item | Notes |
| --- | --- |
| `Invite` issue / redeem / revoke | privileged type; only `lib/auth` may query it |
| `join/[token]` onboarding with anchor selection | branch growth is additive, never destructive |
| Share cards | OG images for link previews |
| `lib/gedcom` import | tokenizer → parser → mapper → `DraftTree` |
| `lib/gedcom` export | 5.5.1 and 7.0; `*_date_raw` round-trips losslessly |
| Living-person redaction on export | mirrors the `deny` policy in `SCHEMA.md` §6.3 |

---

## Cross-cutting, unscheduled

- **`TRD.md`** — should land alongside Phase 1's first EdgeQL.
- **RTL pass** — the codebase uses logical Tailwind properties throughout; no locale ships until
  this is actually tested in an RTL locale.
- **Accessibility** — canvas keyboard navigation is unsolved and needs a dedicated design pass.
- **`bun test` and the network** — the live-catalog tests in `lib/ai/ai.test.ts` hit the real
  OpenRouter API. Gate them behind an env flag before CI exists.
