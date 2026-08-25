# Switch the AI provider to OpenRouter on the free models router

- **Date:** 2026-08-25
- **Type:** refactor
- **Scope:** `ARCHITECTURE.md`, `CLAUDE.md`, `configs`

## Summary
Replaced `claude-opus-5` via `@anthropic-ai/sdk` with `openrouter/free` via the official
`@openrouter/sdk`, and introduced `lib/ai` as the single boundary that owns the client, the
model id, capability-based provider routing, and the rate-limit queue.

## Why
The provider changed by direction. The boundary was added because `openrouter/free` is not a
model — it is the Free Models Router, which selects an available free endpoint per request.
That makes three properties non-negotiable:

- **Capability is per-endpoint, decided at request time.** Neither image input nor
  `json_schema` is guaranteed. Without `provider: { requireParameters: true }`, the vision
  pipeline would intermittently route to a text-only or unstructured endpoint and return prose
  where the `SketchExtraction` schema was expected.
- **Free endpoints generally permit training on prompts.** Sketch uploads carry names and
  birthdates of living people — precisely the data the
  `living_people_are_hidden_from_the_public` access policy exists to protect. Sending that to
  an endpoint that may retain it defeats the schema-level guarantee.
- **20 requests/minute and 50 requests/day** (1,000/day above $10 of credit) is a development
  budget, not a launch budget for a product whose core loop is viral invitation. Putting the
  provider behind `lib/ai` makes the eventual move to a paid model an environment change
  rather than a rewrite of the vision and agent modules.

## What changed
- **`ARCHITECTURE.md`**
  - New §8.1 "Provider and model routing": the `@openrouter/sdk` client shape, the
    capability→`requireParameters` translation, the `zdr: true` default, free-tier limits, and
    the SDK's camelCase parameter names (`responseFormat` / `jsonSchema` / `imageUrl` /
    `requireParameters`) versus the REST API's snake_case. The assistant became §8.2.
  - §7 step 2 rewritten: `image_url` base64 data URL plus
    `responseFormat: { type: 'json_schema', jsonSchema: { strict: true, … } }`, with HEIC
    transcoded to JPEG because OpenRouter accepts PNG, JPEG, WebP, and GIF only.
  - §8.2 gained the tool-loop hardening paragraph: per-tool argument validation, rejection of
    person ids outside the current tree, and an 8-turn cap.
  - `lib/ai` added to the directory layout in §1 and §2.
- **`CLAUDE.md`** — the AI integration rules were replaced wholesale. New binding rules:
  `@openrouter/sdk` is the only client; `lib/ai` is the only module that names a model;
  check field names against the SDK rather than the HTTP docs; always pair
  `requireParameters` with the parameters you need; fail loudly instead of degrading;
  `zdr: true` by default; validate every tool argument.
- **`configs/index.ts`** — the `ai` block now reads `OPENROUTER_API_KEY`,
  `RELATREE_AI_MODEL` (default `openrouter/free`), `RELATREE_AI_APP_TITLE`,
  `RELATREE_AI_HTTP_REFERER`, `RELATREE_AI_REQUIRE_ZDR`, `RELATREE_AI_RPM`,
  `RELATREE_AI_RPD`, `RELATREE_AI_MAX_TOOL_TURNS`, and `RELATREE_AI_MAX_TOKENS`. The
  Anthropic-specific `visionEffort` / `agentEffort` keys and the `Effort` type were removed —
  `output_config.effort` has no OpenRouter equivalent.
- **`configs/index.ts`** — `media.visionMimeTypes` added alongside `acceptedMimeTypes` to make
  the upload-versus-vision format gap explicit rather than implicit.
- **`assertProductionSecrets()`** now requires `OPENROUTER_API_KEY`.

## Action required
- **Install the SDK** when project init lands: `bun add @openrouter/sdk`.
- **Rename the environment variable**: `ANTHROPIC_API_KEY` → `OPENROUTER_API_KEY`. Any
  deployment carrying the old name will fail `assertProductionSecrets()` at boot.
- **`RELATREE_MODEL` → `RELATREE_AI_MODEL`**, and `RELATREE_MAX_TOKENS` →
  `RELATREE_AI_MAX_TOKENS`. `RELATREE_VISION_EFFORT` and `RELATREE_AGENT_EFFORT` are gone.
- **Fund the account to $10** to lift the daily cap from 50 to 1,000 requests before any user
  testing. At 50/day the vision pipeline is exhausted by roughly a dozen uploads.
- **`zdr: true` will sometimes empty the free pool.** Expect `failed` drafts with a
  no-endpoint reason during development. Set `RELATREE_AI_REQUIRE_ZDR=false` only for testing
  with synthetic data, never against real family records.
- **HEIC transcoding is unimplemented.** `lib/vision` must convert before the first vision
  call or every iPhone upload fails.
- **Free-tier suitability is unproven.** Whether any free endpoint extracts a hand-drawn
  family tree accurately enough to be worth reviewing is an open question. Benchmark against
  a set of real sketches before Phase 3 commits to it.

## Verification
- OpenRouter SDK surface, `openrouter/free` routing, free-tier limits (20 rpm / 50 rpd /
  1,000 rpd above $10), `responseFormat.jsonSchema`, `provider.requireParameters`,
  `provider.zdr`, and the `image_url` base64 shape were each confirmed against current
  OpenRouter documentation via Context7 rather than recalled.
- `bun build configs/index.ts --target=bun` → bundled 2 modules, exit 0. Transpile only,
  **not** a typecheck.
- `grep` for `ANTHROPIC`, `claude-opus`, and the removed `Effort` type across
  `configs/`, `ARCHITECTURE.md`, `CLAUDE.md`, and `SCHEMA.md` → no remaining references.
- `bun run check`, `bun run typecheck`, and `bun test` were **not** run — still no
  `package.json` and no dependencies installed.
- **No code was executed against the OpenRouter API.** No key is configured and `lib/ai` does
  not exist yet; everything above is documentation and configuration.
