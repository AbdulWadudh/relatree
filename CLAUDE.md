# gstack

Use the `/browse` skill from gstack for all web browsing. Never use `mcp__claude-in-chrome__*` tools.

Available gstack skills:

- `/office-hours`
- `/plan-ceo-review`
- `/plan-eng-review`
- `/plan-design-review`
- `/design-consultation`
- `/design-shotgun`
- `/design-html`
- `/review`
- `/ship`
- `/land-and-deploy`
- `/canary`
- `/benchmark`
- `/browse`
- `/connect-chrome`
- `/qa`
- `/qa-only`
- `/design-review`
- `/setup-browser-cookies`
- `/setup-deploy`
- `/setup-gbrain`
- `/retro`
- `/investigate`
- `/document-release`
- `/document-generate`
- `/codex`
- `/cso`
- `/autoplan`
- `/plan-devex-review`
- `/devex-review`
- `/careful`
- `/freeze`
- `/guard`
- `/unfreeze`
- `/gstack-upgrade`
- `/learn`

---

# Relatree — agent directives

Mobile-first, ego-centric family graph. Bun + HonoX + EdgeDB + React Flow.
Read `ARCHITECTURE.md` before touching anything structural, `SCHEMA.md` before touching data.

## Commands

| Command | Purpose |
| --- | --- |
| `bun run dev` | HonoX dev server (Vite middleware on Bun) |
| `bun run build` | `vite build --mode client && vite build` |
| `bun run start` | serve the production build from `dist/` |
| `bun run check` | **Biome lint + format check — the gate. Must pass before any commit.** |
| `bun run check:fix` | `biome check --write .` |
| `bun run typecheck` | `bunx tsc --noEmit` — type verification only, never a build step |
| `bun test` | Bun's native test runner |
| `bun run db:create` | author a migration after editing `dbschema/*.gel` (Gel CLI) |
| `bun run db:migrate` | apply pending migrations |
| `bun run db:generate` | regenerate typed query builder / query bindings |

`bun run check` is the single source of truth for lint and format. If it passes, the code is
formatted correctly; do not hand-tune whitespace.

## Toolchain constraints

1. **Bun only.** Use `Bun.serve`, `Bun.file`, `Bun.write`, `Bun.spawn`, `Bun.password`,
   `Bun.env`, and Web Crypto. Never import `fs`, `path`, `crypto`, `child_process`, or any
   other `node:` builtin where a Bun or Web API exists. Never add a dependency whose only
   purpose is to polyfill something Bun ships.
2. **Biome only.** No ESLint, no Prettier, no `stylelint`, no config files for them. `tsc` is
   allowed **only** as `--noEmit` type verification; it is never part of the build.
3. **No package manager other than Bun.** No `npm`/`yarn`/`pnpm` lockfiles or scripts.
4. **Add a dependency only when Bun and the existing stack genuinely cannot do the job**, and
   say why in the changelog entry. Graph layout, date fuzzing, and kinship logic are written
   in-repo on purpose.
5. **EdgeQL is written by hand** in `lib/db/queries/*` and `lib/db/mutations/*`. No ORM, no
   query-building abstraction layer on top of EdgeQL.

## Code rules

1. **File size: hard ceiling 250–300 lines.** At 250 lines, split into single-responsibility
   modules. This applies to `.ts`, `.tsx`, and `.gel` alike.
2. **One function, one responsibility.** Decompose until each helper is testable in isolation
   without mocking the world.
3. **Strict TypeScript.** No `any`, no non-null `!` assertions, no `as` casts to silence the
   checker. Model uncertainty with unions and narrow it.
4. **Comments are minimal and high-signal.** Explain a non-obvious constraint or a decision
   that would otherwise be reverted. Never narrate what the code already says. Never leave
   commented-out code — delete it; git remembers.
5. **Errors are values at boundaries.** API handlers return typed error shapes; they do not
   throw across the SSR boundary.

## Building UI — required skills

**Before writing or changing any UI, invoke all three of these skills and follow their
guidance.** This is not optional and not a judgement call; it applies to new components,
restyling, layout changes, and design fixes alike.

| Skill | Use it for |
| --- | --- |
| `ui-styling` | shadcn/ui composition, Tailwind patterns, theming, dark mode, accessible primitives |
| `ui-ux-pro-max` | design intelligence: type, colour, spacing, interaction, responsive layout, UX guidelines |
| `web-design-guidelines` | audit the result against Web Interface Guidelines before calling it done |

Run `ui-styling` and `ui-ux-pro-max` *before* building, and `web-design-guidelines` *after*,
as the review gate. Record in the changelog that the audit ran.

## Styling rules

1. **Canonical, logical Tailwind classes only.** `ms-*`, `me-*`, `ps-*`, `pe-*`, `inset-s-*`,
   `inset-e-*`, `start-*`, `end-*`, `data-[side=inline-end]:-inset-s-1`. Physical shorthands
   (`ml-*`, `mr-*`, `pl-*`, `pr-*`, `left-*`, `right-*`) are a review-blocking error — the app
   ships RTL locales.
2. **shadcn/ui with `--preset b6WyDtdWcs`.** Use the preset's tokens; do not hardcode hex
   colours or arbitrary spacing values when a token exists.
3. **The root viewport never scrolls.** `overflow-hidden` on the document root and app shell.
   Only designated inner panels scroll.
4. **Panel chrome is static.** Headers, toolbars, and tab bars inside side panels are
   `shrink-0`. Scrolling belongs to the content list beneath them, and nothing else.
5. **Mobile chrome stays minimal.** Every persistent element on a phone viewport must justify
   the pixels it costs.
6. **Motion.dev animates `transform` and `opacity` only.** Never animate layout-triggering
   properties.

## Component primitives — reach for these before hand-rolling

The registry is `--preset b6WyDtdWcs` on the Base UI style (`base-luma`, `rtl: true`). If a
primitive below covers the behaviour, use it; a bespoke reimplementation of one is a
review-blocking error, because the primitive already carries the focus management, keyboard
handling, portalling and RTL side-logic that a hand-rolled version silently drops.

| Need | Primitive | Notes |
| --- | --- | --- |
| Split or adjustable layout regions | **`Resizable`** (`ResizablePanelGroup` / `ResizablePanel` / `ResizableHandle`) | The layout primitive for any two-or-more region surface — canvas + inspector, list + detail. Do not hand-roll a drag-to-resize splitter. |
| Any scrolling section | **`ScrollArea`** | Every designated scroll region uses it, not a bare `overflow-y-auto`. Its viewport carries inline `overflow: scroll`, so an SSR page still scrolls with JavaScript disabled and only the custom scrollbar waits for hydration. |
| Contextual detail on hover or focus | **`HoverCard`** | Pointer devices only by design. Anything a phone must also reach needs a second, tap-reachable surface — see `PersonName` + `KinshipReadout`. |
| Transient confirmation of something that happened | **`Toaster`** (sonner) via the `Flash` island | Mounted once. Server handlers redirect with a `flash` code from `lib/flash.ts`; the island raises the toast and strips the parameter. |

**Icons are Hugeicons, and only Hugeicons.** `@hugeicons/react` for the renderer,
`@hugeicons/core-free-icons` for the glyphs:

```tsx
import { Cancel01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';

<HugeiconsIcon icon={Cancel01Icon} size={16} strokeWidth={2} aria-hidden={true} />
```

No `lucide-react`, no `@phosphor-icons/react`, no inline `<svg>` for something the set already has.
Two icon families in one interface is visible — stroke weight, corner radius and optical size differ
between sets, and the mismatch reads as a bug. Size with the `size` prop rather than a `size-*`
class: the component renders an `<svg>` with explicit width and height attributes, so a utility class
fights an attribute instead of replacing it.

The registry does not reliably emit Hugeicons even with `"iconLibrary": "hugeicons"` in
`components.json`. **After `shadcn add`, check the new file's icon imports and convert them** — this
is the one place where registry output is expected to need editing.

**`useId` is unsafe inside an island.** HonoX hydrates every island as its own React root, so
the server's `useId` counter and the client's do not agree and React reports a hydration
mismatch it will not patch up. The consequence is not cosmetic: a mismatched id silently breaks
whatever it was linking — `htmlFor` to its input, `aria-describedby` to its description. Use a
stable literal id, or derive one from data you already have. Registry components that call
`useId` internally need an explicit `id` passed in.

**Toasts never carry form validation.** A toast is transient, takes no focus, and is not bound
to a field. A rejected form renders inline field errors plus a focusable `role="alert"` summary
server-side; toasts are for writes that succeeded. Flash codes are a closed set in
`lib/flash.ts` — never interpolate a message out of the query string.

## Layout rules

1. **All source lives under `src/`** — `src/app`, `src/lib`, `src/configs`. Root holds only
   `changelogs/`, `dbschema/` (the EdgeDB CLI expects it there), docs, and tool configs that
   their own tools anchor to the root.
2. **Tests live in `tests/`, never beside the code**, mirroring the source tree:
   `src/lib/ai/search.ts` is tested by `tests/lib/ai/…`. Source directories stay uncluttered.
3. **Tests import through aliases** (`@lib/*`, `@/*`, `@configs`), not relative paths, so a
   move on either side does not rewrite every import.
4. **Path aliases must be declared twice** — `tsconfig.json` `paths` for the type checker and
   `resolve.alias` in `vite.config.ts` for the bundler. tsconfig alone silently fails at build.
5. **Route globs are explicit.** HonoX hardcodes `import.meta.glob('/app/routes/**')` and
   `@hono/vite-build` keeps its own `entry` default. Both are overridden in `src/app/server.ts`
   and `vite.config.ts`; a wrong glob fails silently as an empty bundle, not an error.

## Architecture rules

1. **Islands are for interaction.** If it does not need the pointer, the viewport, or a
   stream, it is an SSR component in `app/components/` and ships no JavaScript.
2. **Island props are plain and serializable.** No functions, no class instances, no `Date` —
   dates cross as ISO strings.
3. **`FamilyCanvas` is the only owner of canvas state.** Cross-island communication goes
   through the typed `focus-bus`, never through context spanning island roots.
4. **All writes go through `lib/db/mutations/*`,** inside a transaction, with
   `current_user_id` set and the guards in `guards.ts` applied.
5. **The kinship engine stays pure.** `lib/relations` imports nothing from `app/`, `lib/db`,
   or React — it runs identically in the browser and on the server.
6. **Nothing the vision pipeline or the agent produces mutates the live graph.** Both write
   `DraftTree` rows and require explicit human confirmation to commit.

## AI integration rules

- **Provider: OpenRouter via the official `@openrouter/sdk`.** Default model
  `openrouter/free` (the Free Models Router). Never use `@anthropic-ai/sdk`, the OpenAI SDK,
  or a raw `fetch` against `openrouter.ai` — the SDK is the only client.
- **`lib/ai` is the only module that constructs a client or names a model.** `lib/vision` and
  `lib/agent` declare capabilities and pass messages; they never touch `config.ai.model`.
- **The SDK camelCases what the REST API snake_cases**: `responseFormat`, `jsonSchema`,
  `imageUrl`, `requireParameters`. Pasting a payload from the REST docs into `chat.send`
  silently drops the parameter. Check every field name against the SDK, not the HTTP docs.
- **`openrouter/free` is a router, not a model.** Capability is decided per endpoint at
  request time. Always pass `provider: { requireParameters: true }` together with the
  parameters you actually need, so routing excludes endpoints that cannot honour them.
- **Fail loudly, never degrade silently.** If routing finds no endpoint, or `json_schema`
  validation fails, mark the draft `failed` with a reason. Do not fall back to parsing JSON
  out of prose — a half-parsed family tree is worse than no family tree.
- **`provider: { zdr: true }` on every request** unless `RELATREE_AI_REQUIRE_ZDR` is
  explicitly disabled. Free endpoints generally permit training on prompts, and sketch
  uploads contain names and birthdates of living people.
- **Respect the free tier's limits** (20 req/min; 50 req/day, or 1,000 with ≥ $10 credit).
  Requests go through the queue in `lib/ai`; `429` surfaces as a user-visible retry message,
  never a stack trace.
- **Structured extraction uses `responseFormat: { type: 'json_schema', jsonSchema: { strict: true, … } }`**,
  not prompt-instructed JSON parsing.
- **Transcode HEIC to JPEG before any vision call.** OpenRouter accepts PNG, JPEG, WebP, and
  GIF only.
- **Validate every tool argument** in the agent loop and reject person ids outside the current
  tree. Free-endpoint tool calling produces malformed arguments and invented ids routinely.
- **Identity resolution is deterministic code** in `lib/vision/resolve.ts`. The model
  extracts; it does not decide who is who.

## Changelog protocol

Every change gets an entry at `changelogs/YYYY/MM/YYYY-MM-DD-<slug>.md` using the template in
the most recent existing entry: title, `Date` / `Type` / `Scope` metadata, then **Summary**,
**Why**, **What changed**, **Action required** (write `None.` explicitly when there is none),
and **Verification** (the actual commands run and their outcome — never a claim you did not
execute).

## Definition of done

`bun run check` passes, `bun run typecheck` passes, `bun test` passes, no file exceeds 300
lines, no physical Tailwind classes, and a changelog entry exists.
