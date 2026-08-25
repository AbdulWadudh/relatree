# Relatree — Architecture

Ego-centric family graph. HonoX SSR shell, React islands for interaction, EdgeDB as the
graph store, Bun as the only runtime.

---

## 1. System shape

```
Browser
  └─ HonoX SSR document (static shell, zero JS by default)
       └─ React islands (hydrated, interactive)
            ├─ FamilyCanvas       @xyflow/react viewport
            ├─ InspectorDrawer    person detail + relation paths
            ├─ DraftReviewPanel   vision/agent staged diffs
            └─ AgentChat          Graph-RAG conversation
  └─ fetch → /api/* (Hono route handlers, JSON)

Bun.serve
  └─ HonoX app
       ├─ routes/          SSR pages + API handlers
       ├─ lib/db           EdgeDB client, query + mutation modules
       ├─ lib/relations    kinship engine (pure, isomorphic)
       ├─ lib/ai           OpenRouter client + capability routing
       ├─ lib/vision       sketch → DraftTree pipeline
       ├─ lib/agent        Graph-RAG tool loop
       └─ lib/gedcom       5.5.1 / 7.0 import + export

EdgeDB
  └─ graph store, identity, sessions, drafts, media metadata

Object storage (S3-compatible)
  └─ raw bytes for MediaAsset; EdgeDB holds only keys + checksums
```

There is no separate API server. HonoX owns both SSR and `/api/*`. There is no ORM — EdgeQL
is written directly in `lib/db/queries/*`.

---

## 2. Directory layout

```
app/
  server.ts                 Bun.serve entry, HonoX app assembly
  client.ts                 island hydration entry (React hydrateRoot)
  routes/
    _renderer.tsx           document shell; sets overflow-hidden on the root
    _middleware.tsx         session resolution → c.set('user')
    index.tsx               marketing / onboarding
    t/[treeId]/index.tsx    canvas page (SSR seed + island mount)
    join/[token].tsx        viral invite landing
    api/                    JSON handlers, one file per resource
  islands/
    canvas/                 FamilyCanvas, PersonNode, UnionEdge, ExpandGuard
    inspector/              InspectorDrawer, RelationPathPopover
    draft/                  DraftReviewPanel, EntityMatchRow
    agent/                  AgentChat, ProposalCard
  components/               server-only presentational (never hydrated)
lib/
  db/                       client factory, request globals, queries, mutations
  relations/                kinship engine (pure TS, runs on both sides)
  layout/                   deterministic generational graph layout
  ai/                       OpenRouter client, capability routing, rate-limit queue
  vision/                   upload → extract → stage → resolve
  agent/                    tool definitions, retrieval, proposal writer
  gedcom/                   tokenizer, parser, mapper, serializer
  auth/                     Bun.password hashing, session issue/verify
dbschema/
  default.esdl              mirror of SCHEMA.md §7 (see the sync rule there)
  migrations/
changelogs/YYYY/MM/
```

Hard ceiling of 250–300 lines per file. `FamilyCanvas.tsx` is a mount-and-wire shell only;
node types, edge types, layout, and viewport control each live in their own module.

---

## 3. SSR vs. client island boundary

The rule: **anything that needs the pointer, the viewport, or a stream is an island.
Everything else is SSR and ships no JavaScript.**

| Concern | Where | Why |
| --- | --- | --- |
| Document shell, meta, OG cards for share links | SSR | crawlable, instant paint, viral preview |
| Initial focal person + radius-2 neighbourhood | SSR (serialized into island props) | first canvas frame has no request waterfall |
| Pan / zoom / drag, node selection, `setCenter` | Island | requires DOM + the React Flow store |
| Relation label for a rendered node | Island, from the SSR-seeded subgraph | avoids a round trip per node |
| Expand-all count preview | API call from island | the count is a server aggregate, not a client walk |
| Draft diff review | Island | stateful multi-step confirmation |
| Agent chat | Island | streamed tokens |

Islands receive **plain serializable props only** — no functions, no class instances, no
`Date`. Dates cross the boundary as ISO strings and are parsed inside the island.

Exactly one island owns canvas state (`FamilyCanvas`). Inspector, draft, and agent islands
talk to it through a small `focus-bus` module (a typed `EventTarget`), not through React
context — separate islands are separate React roots and share no provider tree.

---

## 4. Viewport discipline

The root viewport never scrolls: the document root and the app shell are `overflow-hidden`
and the canvas fills the remaining space. Inside side panels, chrome (header, tab bar,
toolbar) is `shrink-0`; only the content list beneath it scrolls. On mobile the inspector is
a Motion.dev bottom sheet with three snap points, and the sheet body is the sole scroll
container.

Tailwind usage is canonical and logical throughout: `ms-*`, `me-*`, `inset-s-*`,
`data-[side=inline-end]:-inset-s-1`. Physical shorthands (`ml-*`, `pr-*`, `left-*`) are a
review-blocking error — the app ships RTL locales.

---

## 5. Data flow

### 5.1 Read path (canvas)

1. `GET /t/:treeId?focus=:personId` — the SSR handler resolves the session, sets EdgeDB
   globals, and runs `fetchNeighbourhood(treeId, focusId, radius = 2)`.
2. That query returns a bounded subgraph: persons, parentage edges (with the `parentage` link
   property), partnership `Relationship` rows, and per-node `ancestorCount` /
   `descendantCount` so the client can render expand affordances without another call.
3. The subgraph is serialized into `FamilyCanvas` props. The island builds React Flow nodes
   via `lib/layout/generational.ts` and mounts with `fitView` centred on the focal node.
4. Expanding a node calls `GET /api/tree/:id/neighbourhood?anchor=&radius=1`; the response is
   merged into the client subgraph store, deduped by id.

### 5.2 Focal recomputation

Changing the focal person **does not refetch** when the new focus already sits inside the
loaded subgraph. `lib/relations` recomputes every visible label from the in-memory graph and
the canvas animates `setCenter` to the new focal node. A refetch is issued only when the new
focus is on the boundary of the loaded set.

### 5.3 Expand-all safeguard

`POST /api/tree/:id/expand-preview { anchor, direction }` returns
`{ nodes, edges, generations, estimatedRenderMs }`, computed as an EdgeQL aggregate — the
client never walks the full graph to discover how big it is. Above 150 nodes the island opens
a Motion.dev confirmation modal quoting exact counts. Above 1,200 nodes expand-all is refused
and the user is offered a generation-limited expansion instead.

### 5.4 Write path

All mutations go through `lib/db/mutations/*`, never from an island directly. Every mutation
sets `current_user_id`, runs inside a single EdgeDB transaction, and re-checks the graph
invariants that access policies cannot express (§6.3).

---

## 6. Graph traversal

### 6.1 Edge model

The canvas graph is a multigraph over three edge kinds:

- **parentage** — `Person.parents`, a multi link carrying the link property
  `parentage: ParentageKind`, with `children` as the computed backlink. Directed.
- **partnership** — `Relationship` objects linking two or more `Person` rows. Undirected.
- **sibling** — derived, never stored. Two persons are siblings iff they share at least one
  parent; full vs. half follows from the size of the shared-parent intersection.

### 6.2 Neighbourhood expansion

Breadth-first from the focal node across all three edge kinds, bounded by radius. Executed
server-side in a single EdgeQL query using explicit per-level link expansion rather than a
recursive traversal — depth is small (≤ 3), and bounded expansion keeps the query plan stable
and the result shape predictable.

### 6.3 Invariants enforced in the mutation layer

Database constraints cover single-hop rules (a person is not their own parent, a
`Relationship` has at least two partners, `gedcom_xref` is unique per tree). Two rules are
not expressible as constraints and are enforced in `lib/db/mutations/guards.ts` inside the
same transaction:

- **Ancestry acyclicity** — before linking `child → parent`, walk the parent's ancestors and
  reject if the child appears. Unbounded depth; cost is bounded by tree height.
- **Chronological sanity** — a parent's birth should precede the child's, subject to date
  precision. Violations are warnings, not hard failures: real genealogies contain bad dates,
  and rejecting them loses data.

### 6.4 Kinship engine (`lib/relations`)

Pure, dependency-free, isomorphic. Runs unchanged inside the island and on the server (the
agent uses it to phrase answers).

1. **Path search** — bidirectional BFS between ego and target over the multigraph, collecting
   all minimal-length paths up to `maxPaths` (default 4) and `maxDepth` (default 8).
2. **Canonicalization** — each path collapses to a `KinshipVector`:
   `{ up, down, viaPartner, side, half, step, adoptive }`, where `up` is the number of
   generations ascended to the lowest common ancestor and `down` the number descended.
3. **Labelling** — the vector resolves against a locale table. `degree = min(up, down) - 1`
   and `removal = |up - down|`; `up = 0` is a descendant line, `down = 0` an ancestor line,
   `up = 1, down = 1` a sibling. `side` (paternal / maternal / both) comes from the first
   ascending edge. Locale tables are pluggable modules, because English collapses
   distinctions that South Asian kinship vocabularies keep — the engine emits vectors, the
   locale emits words.
4. **Composite labels** — multiple distinct vectors (consanguineous marriage, remarriage)
   render as `Cousin / Nephew`, ordered by path length. Every label carries its full
   traversal, surfaced in a Motion.dev popover: `You → Mother → Brother → Son`. Each hop in
   that popover is itself a focus link.

Ages are computed client-side in `lib/relations/age.ts`, not as a database computed. A
computed that depends on the current time is volatile, cannot be indexed, and would be
recalculated on every read for every row in the neighbourhood.

---

## 7. Vision pipeline — sketch to tree

One `DraftTree` row per upload, driving this state machine:

```
uploaded ─▶ parsing ─▶ review ─▶ committing ─▶ committed
              │          │            │
              ▼          ▼            ▼
            failed   discarded      failed
```

1. **Upload** — `POST /api/media` streams the file with `Bun.file`, hashes it with Web Crypto
   (SHA-256), and writes a `MediaAsset`. An identical checksum within the same tree
   short-circuits to the existing asset.
2. **Extract** — an `image_url` content part carrying a base64 data URL, with
   `responseFormat: { type: 'json_schema', jsonSchema: { name: 'SketchExtraction', strict: true, schema } }`
   pinned to persons with bounding boxes, raw date strings, and typed edges. Requires the
   `vision` and `structured` capabilities (§8.1). The resolved model id and raw response are
   stored on the draft for audit and replay.
   HEIC uploads are transcoded to JPEG first — OpenRouter accepts PNG, JPEG, WebP, and GIF
   only, and a mobile-first product receives HEIC constantly.
3. **Stage** — extraction rows become `DraftPerson` / `DraftRelationship`. Nothing touches the
   live graph.
4. **Resolve** — each `DraftPerson` is scored against existing tree members: trigram name
   similarity, date-window overlap, and structural agreement of already-matched neighbours.
   The top candidate and its confidence land on `DraftPerson.match_candidate` /
   `match_confidence`. Scoring is deterministic and lives in `lib/vision/resolve.ts` — the
   model is never asked to decide identity.
5. **Review** — `DraftReviewPanel` renders a side-by-side diff. Every row requires an explicit
   `resolution` (`create` / `merge` / `ignore`); commit stays disabled while any row is
   `unresolved`.
6. **Commit** — a single transaction inserts new persons, merges into matched ones, and
   creates edges. Draft rows are retained (`committed`) as an audit trail alongside the media
   asset they came from.

---

## 8. AI provider and the Graph-RAG assistant

### 8.1 Provider and model routing

Every model call in the product — vision extraction and the assistant alike — goes through
`lib/ai`, which wraps the official OpenRouter SDK (`@openrouter/sdk`). No feature module
constructs a client or names a model itself.

```ts
const client = new OpenRouter({ apiKey: config.ai.apiKey });
await client.chat.send({ model, messages, responseFormat, provider, stream });
```

The default model is `openrouter/free` — the Free Models Router, which selects an available
free endpoint per request. Three consequences shape the design:

**Capability is per-endpoint, not per-model.** Because the router picks the endpoint at
request time, neither image input nor `json_schema` is guaranteed. `lib/ai` therefore takes a
declared capability set per call site (`vision`, `structured`, `tools`) and translates it into
`provider: { requireParameters: true }`, which excludes endpoints that do not support every
parameter in the request. When routing finds nothing, the call **fails loudly** — a draft moves
to `failed` with the reason recorded. It never silently downgrades to an unvalidated response,
because a half-parsed family tree is worse than no family tree.

**Free endpoints generally permit training on prompts.** Sketch uploads carry names and
birthdates of living people, which is exactly the data the
`living_people_are_hidden_from_the_public` policy exists to protect. `lib/ai` therefore sends
`provider: { zdr: true }` on every request, restricting routing to zero-data-retention
endpoints. This narrows the free pool further and will sometimes leave it empty; that is the
correct trade, and it is a config flag (`RELATREE_AI_REQUIRE_ZDR`) rather than a code change if
a deployment decides otherwise.

**Free rate limits are 20 requests/minute and 50 requests/day**, rising to 1,000/day once the
account holds at least $10 of credit. That is adequate for development and unusable for the
viral onboarding loop this product is built around. `lib/ai` enforces a client-side queue and
surfaces `429` as a user-visible "try again shortly" rather than a stack trace. Moving to a
paid model is an environment change (`RELATREE_AI_MODEL`), not a refactor — which is the whole
reason the provider sits behind `lib/ai`.

Note the SDK camelCases what the HTTP API snake_cases: `responseFormat` / `jsonSchema` /
`imageUrl` / `requireParameters`, not `response_format` / `json_schema` / `image_url` /
`require_parameters`. Copying a payload out of the REST docs into the SDK will silently drop
the parameter.

### 8.2 The assistant

`lib/agent` runs a tool loop through `lib/ai`. Retrieval is structural rather than
embedding-based: the graph is small, typed, and exactly queryable, so the agent gets tools
instead of a vector index.

| Tool | Purpose |
| --- | --- |
| `find_person` | fuzzy name/date lookup scoped to the current tree |
| `get_person` | full record plus immediate edges |
| `relate` | runs the kinship engine between two persons; returns vectors and paths |
| `neighbourhood` | bounded subgraph around an anchor |
| `propose_edit` | writes a `DraftTree` with `origin := agent` — never mutates directly |

Every tool executes as the requesting user with `current_user_id` set, so access policies
bound retrieval: the agent cannot read trees the user does not belong to. Answers cite person
ids and the chat renders them as focus links, so any answer is one tap from the canvas.

Proposed edits reuse the vision draft machinery and the same review panel. The agent has no
write path that bypasses human confirmation.

The loop declares the `tools` capability, so `requireParameters` keeps it on endpoints that
actually support function calling. Tool-calling quality on free endpoints is materially worse
than on frontier models: expect malformed arguments and invented person ids. Every tool
therefore validates its own arguments against a schema and returns a typed error the model can
recover from, and `find_person` / `get_person` reject any id outside the current tree. The loop
is capped at `RELATREE_AI_MAX_TOOL_TURNS` (default 8) and ends with a user-visible failure
rather than looping until the daily quota is spent.

---

## 9. Identity, sessions, sharing

Passwords are hashed with `Bun.password` (argon2id). Session tokens are 32 random bytes from
Web Crypto; only the SHA-256 hash is stored. `_middleware.tsx` resolves the cookie to a
`User` and sets the EdgeDB global `current_user_id` on the request-scoped client.

`Session` and `User` carry **no access policies**. Session resolution happens before an
identity exists, so a policy on those types would deadlock the lookup that establishes the
identity the policy depends on. They are reachable only through `lib/auth`, the sole module
permitted to construct a globals-free client. Every other type is policy-guarded (SCHEMA.md §6).

Viral invites are `Invite` rows: a hashed token, an optional `anchor` person, a granted role,
an expiry, and a use counter. Accepting an invite creates a `TreeMembership` and, when an
anchor was set, links the new user to that person. Invitees receive a role, never ownership —
branch growth is additive and cannot overwrite existing nodes.

---

## 10. Performance posture

- The canvas renders a bounded subgraph, never the whole tree. React Flow's own
  virtualization is the second line of defence, not the first.
- Layout is deterministic and pure (`lib/layout/generational.ts`), so it memoizes on subgraph
  identity and can be moved into a worker if profiling demands it.
- Relation labels are computed once per subgraph change and cached by `(focalId, targetId)`.
  Changing focus invalidates the whole cache, which is correct and cheap at neighbourhood
  size.
- Motion.dev animates `transform` and `opacity` only. Layout-triggering properties are never
  animated.

---

## 11. Related documents

- `SCHEMA.md` — full EdgeDB schema, constraints, access policies
- `TRD.md` — API contracts, EdgeQL queries, GEDCOM mapping, draft state machine
- `ROADMAP.md` — phased milestones
- `CLAUDE.md` — agent directives and toolchain rules
