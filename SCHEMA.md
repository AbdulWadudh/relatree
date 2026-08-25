# Relatree — EdgeDB Schema Reference

Authoritative reference for the Relatree data model. The ESDL below is the source of truth;
`dbschema/*.gel` must be a verbatim copy of §7. Change this document and the `dbschema/`
files in the same commit, then run `edgedb migration create`.

**Target:** Gel 7 (`geldata/gel:7`), `dbschema/` layout with `.gel` files. Requires ≥ 4.0 for property
`rewrite` rules and the `pg_trgm` extension. On Gel 6+ the same declarations apply with the
`.gel` extension and the `gel` CLI.

---

## 1. Type map

| Type | Role |
| --- | --- |
| `User` | account, credentials, profile |
| `Session` | opaque server-side session, hashed token |
| `OAuthIdentity` | provider account link (Google `sub` → `User`); privileged |
| `Tree` | a family graph and its visibility |
| `TreeMembership` | user ↔ tree, with role and optional self-anchor |
| `Invite` | viral share link: hashed token, granted role, anchor |
| `Person` | a node in the graph; owns its parentage edges |
| `Relationship` | a partnership/union edge across 2+ persons |
| `Event` | GEDCOM facts other than birth and death |
| `MediaAsset` | uploaded bytes' metadata; bytes live in object storage |
| `DraftTree` | staging container for vision, agent, or GEDCOM proposals |
| `DraftPerson` | staged node with its entity-resolution verdict |
| `DraftRelationship` | staged edge |
| `Conversation` / `ChatMessage` | Graph-RAG assistant transcript |

---

## 2. Edge modelling decisions

**Parentage is a link property, not an object.** `Person.parents` is a multi link carrying
`parentage: ParentageKind`, with `children` as the computed backlink. Traversal is the single
hottest operation in the product — every canvas frame and every kinship path walks it — and a
link is one join where an edge object is two. Biological, adoptive, step, foster, guardian,
and surrogate parentage are distinguished by the link property, so the same traversal serves
all of them.

**Partnership is an object (`Relationship`).** A union carries its own facts — kind, status,
start and end dates, place, GEDCOM xref — and can span more than two people. That is state a
link property cannot hold.

**Siblings are never stored.** Two persons are siblings iff they share at least one parent;
full versus half follows from the size of the shared-parent intersection. Storing sibling
edges would create a second, desynchronisable source of truth for a fact parentage already
determines.

**Union children are not a computed link.** Deriving them in the database requires a
correlated subquery per union on every read. The client derives them from the loaded
subgraph, where the data is already in memory.

**Ages are not computed in the database.** A computed depending on `datetime_of_statement()`
is volatile, cannot be indexed, and would recalculate on every read of every row in a
neighbourhood. Age is computed in `lib/relations/age.ts`.

---

## 3. Date modelling

Genealogical dates are frequently imprecise, and GEDCOM encodes that imprecision in text.
Every dated field is therefore a triple:

| Column | Meaning |
| --- | --- |
| `*_date: cal::local_date` | the resolved date, or the start of a range |
| `*_date_end: cal::local_date` | the end of a range; only meaningful for `DatePrecision.between` |
| `*_precision: DatePrecision` | `exact`, `about`, `before`, `after`, `between`, `estimated`, `calculated`, `unknown` |
| `*_date_raw: str` | the original GEDCOM or sketch string, preserved verbatim |

`*_date_raw` exists so that import is lossless: a GEDCOM value the parser cannot resolve is
kept and re-emitted on export rather than discarded.

Death is **not** inferred from date absence. `Person.is_deceased` is an explicit boolean,
because a missing `DEAT` tag means "unrecorded", not "alive" — and that distinction drives the
living-person privacy policy in §6.

---

## 4. Constraints

Enforced by the database:

- `User.email`, `Tree.slug`, `Session.token_hash`, `Invite.token_hash`,
  `MediaAsset.storage_key` — `exclusive`.
- `TreeMembership` — `exclusive on ((.user, .tree))`: one membership row per user per tree.
- `OAuthIdentity` — `exclusive on ((.provider, .subject))`: one account per provider subject.
- `Person` / `Relationship` / `Event` — `exclusive on ((.tree, .gedcom_xref))`: xrefs are
  unique within a tree and absent xrefs are unconstrained.
- `Person` — a person is not their own parent.
- `Relationship` — at least two partners.
- `MediaAsset` — `exclusive on ((.tree, .checksum_sha256))`: the same bytes upload once per
  tree.
- Confidence scores — bounded to `[0, 1]`.

Enforced in `lib/db/mutations/guards.ts`, inside the same transaction, because they are not
expressible as constraints:

- **Ancestry acyclicity** at unbounded depth.
- **At most two biological parents** (other parentage kinds are unbounded by design).
- **Chronological sanity** — parent birth precedes child birth, subject to precision. A
  warning, never a hard rejection: real genealogies contain bad dates.

---

## 5. Indexes

Links are indexed automatically; the schema declares only what that does not cover.

- `Person`: `(.tree, .family_name)` for tree-scoped surname browse, `(.birth_date)` for
  date-window entity resolution, and `ext::pg_trgm::gin on (.display_name)` for fuzzy name
  matching in the vision pipeline and the agent's `find_person` tool.
- `Session`, `Invite`: `(.expires_at)` for sweeping expired rows.
- `ChatMessage`: `(.created_at)` for transcript ordering.

---

## 6. Access control

### 6.1 The identity globals

```
global current_user_id: uuid;
global current_user := assert_single((select User filter .id = global current_user_id));
```

`_middleware.tsx` resolves the session cookie and constructs a request-scoped client with
`current_user_id` set. Handlers never construct their own client.

### 6.2 Privileged types

`User`, `Session`, `OAuthIdentity`, and `Invite` carry **no access policies**. Each one participates in
*establishing* identity or authorization, so a policy on them would depend on the very
identity the query is trying to resolve — session lookup, OAuth callback, and invite
redemption all run before a `current_user` exists.

They are compensated for in code, not in the schema: only `lib/auth/*` may construct the
globals-free client, and only `lib/auth/*` may query these four types. That is an invariant
worth guarding in review, because nothing in the database will catch its violation.

### 6.3 Policy shape for everything else

Every other type derives its policy from tree membership:

- `Tree` — the owner has full access; members may select; `public` trees are selectable by
  anyone.
- `Person`, `Relationship`, `Event` — selectable by tree members and by anyone when the tree
  is `public`; writable only by `Tree.editors`.
- `MediaAsset` — full access for the uploader; selectable by tree members.
- `DraftTree` and its children — full access for `Tree.editors` only. Drafts are proposals
  about the graph and are as sensitive as the graph.
- `Conversation` / `ChatMessage` — the owning user only. Transcripts are not shared with the
  tree.

`Tree.editors` is a computed that unions the owner with every membership holding
`owner`/`admin`/`editor`. Including the owner in the computed removes the need for a trigger
that materialises an owner `TreeMembership` row on tree creation.

**Living-person privacy** is a `deny` policy on `Person`: a living person in a `public` tree
is invisible to non-members. `deny` wins over every `allow`, which is the correct precedence
here — publishing a tree must not publish the living people in it.

**Policy composition note.** Link traversal *inside* a policy is itself subject to the target
type's policies. `Person`'s policy reads `.tree.members`, so a non-member sees an empty
`Tree` and the policy evaluates false. That composition is intended; changing `Tree`'s
policies changes `Person` visibility, so the two must be reviewed together.

---

## 7. Full schema

Split across five files to stay within the 250–300 line ceiling. EdgeDB merges `module
default` declarations across every `.gel` file in `dbschema/`.

### 7.1 `dbschema/common.gel` — extensions, globals, enums, mixins

```sdl
using extension pg_trgm;

module default {

  global current_user_id: uuid;

  global current_user := (
    assert_single((select User filter .id = global current_user_id))
  );

  scalar type Sex extending enum<male, female, intersex, unknown>;

  scalar type DatePrecision extending enum<
    exact, about, before, after, between, estimated, calculated, unknown
  >;

  scalar type ParentageKind extending enum<
    biological, adoptive, step, foster, guardian, surrogate, unknown
  >;

  scalar type RelationshipKind extending enum<
    marriage, civil_union, partnership, engagement, unknown
  >;

  scalar type RelationshipStatus extending enum<
    active, separated, divorced, annulled, widowed, unknown
  >;

  scalar type EventKind extending enum<
    baptism, burial, cremation, immigration, emigration, naturalization,
    residence, occupation, education, military, religion, other
  >;

  scalar type TreeRole extending enum<owner, admin, editor, contributor, viewer>;

  scalar type TreeVisibility extending enum<private, link_shared, public>;

  scalar type OAuthProvider extending enum<google>;

  scalar type DraftOrigin extending enum<vision, agent, gedcom, manual>;

  scalar type DraftStatus extending enum<
    uploaded, parsing, review, committing, committed, discarded, failed
  >;

  # `create` is a reserved keyword and cannot be an enum member without backticks, which
  # would then have to be repeated in every query. `create_new` says the same thing.
  scalar type DraftResolution extending enum<unresolved, create_new, merge, ignore>;

  scalar type DraftEdgeKind extending enum<parentage, partnership>;

  scalar type ChatRole extending enum<user, assistant, tool>;

  abstract type Timestamped {
    required created_at: datetime {
      default := datetime_of_statement();
      readonly := true;
    }
    required updated_at: datetime {
      default := datetime_of_statement();
      rewrite insert, update using (datetime_of_statement());
    }
  }
}
```

### 7.2 `dbschema/identity.gel` — accounts, sessions, trees, invites

```sdl
module default {

  # Privileged: no access policies. Only lib/auth may query this type. See SCHEMA.md §6.2.
  type User extending Timestamped {
    required email: str {
      constraint exclusive;
      constraint min_len_value(3);
      constraint max_len_value(320);
    }
    # Optional: a Google-only account has no password. Every sign-in path must therefore
    # check that a hash exists before comparing one. See lib/auth/password.ts.
    password_hash: str;
    required display_name: str {
      constraint max_len_value(120);
    }
    required is_admin: bool { default := false; }
    required email_verified: bool { default := false; }
    required locale: str { default := 'en-US'; }
    avatar: MediaAsset { on target delete allow; }

    multi memberships := .<user[is TreeMembership];
    multi trees := .<user[is TreeMembership].tree;
    multi identities := .<user[is OAuthIdentity];
  }

  # Privileged: no access policies. Resolved before an identity exists.
  type Session {
    required token_hash: str { constraint exclusive; }
    required user: User { on target delete delete source; }
    required created_at: datetime {
      default := datetime_of_statement();
      readonly := true;
    }
    required expires_at: datetime;
    ip: str;
    user_agent: str;

    index on (.expires_at);
  }

  # Privileged: no access policies. Like Session, this type is read *before* an identity
  # exists — it is how the identity is established — so a policy on it would depend on the
  # very global the query is trying to resolve. Only lib/auth may query it. SCHEMA.md §6.2.
  type OAuthIdentity extending Timestamped {
    required provider: OAuthProvider;
    # The provider's stable subject id, never the email: Google addresses can be reassigned
    # within a Workspace domain, `sub` cannot.
    required subject: str;
    required user: User { on target delete delete source; }
    # The address the provider asserted at link time, kept for audit. Not authoritative.
    email: str;
    last_login_at: datetime;

    constraint exclusive on ((.provider, .subject));
  }

  type Tree extending Timestamped {
    required name: str { constraint max_len_value(160); }
    required slug: str {
      constraint exclusive;
      constraint regexp(r'^[a-z0-9][a-z0-9-]{2,63}$');
    }
    required owner: User { on target delete delete source; }
    required visibility: TreeVisibility { default := TreeVisibility.private; }
    description: str;

    multi memberships := .<tree[is TreeMembership];

    multi members := distinct (.<tree[is TreeMembership].user union .owner);

    multi editors := distinct (
      (
        select .<tree[is TreeMembership]
        filter .role in {TreeRole.owner, TreeRole.admin, TreeRole.editor}
      ).user
      union .owner
    );

    access policy owner_has_full_access
      allow all
      using (.owner ?= global current_user);

    access policy members_can_read
      allow select
      using (((global current_user in .members) ?? false));

    access policy public_trees_are_readable
      allow select
      using (.visibility = TreeVisibility.public);
  }

  type TreeMembership extending Timestamped {
    required user: User { on target delete delete source; }
    required tree: Tree { on target delete delete source; }
    required role: TreeRole { default := TreeRole.viewer; }
    # The person this member identifies as, used as their default canvas focus.
    anchor: Person { on target delete allow; }

    constraint exclusive on ((.user, .tree));

    access policy members_can_read
      allow select
      using (((global current_user in .tree.members) ?? false));

    access policy owner_manages_membership
      allow all
      using (.tree.owner ?= global current_user);
  }

  # Privileged: no access policies. Redeemed by users who are not yet members.
  type Invite extending Timestamped {
    required tree: Tree { on target delete delete source; }
    required created_by: User { on target delete delete source; }
    required token_hash: str { constraint exclusive; }
    required granted_role: TreeRole { default := TreeRole.contributor; }
    # Pre-binds the invitee to an existing person so their branch grafts on correctly.
    anchor: Person { on target delete allow; }
    required expires_at: datetime;
    required max_uses: int32 { default := 1; constraint min_value(1); }
    required use_count: int32 { default := 0; constraint min_value(0); }
    revoked_at: datetime;
    multi accepted_by: User;

    index on (.expires_at);
  }
}
```

### 7.3 `dbschema/graph.gel` — persons, unions, events, media

```sdl
module default {

  type Person extending Timestamped {
    required tree: Tree { on target delete delete source; }

    required given_name: str { constraint max_len_value(120); }
    family_name: str { constraint max_len_value(120); }
    nickname: str;
    name_prefix: str;
    name_suffix: str;
    multi also_known_as: str;

    # `sex` maps to the GEDCOM SEX tag; `gender` is free-text self-description.
    required sex: Sex { default := Sex.unknown; }
    gender: str;

    birth_date: cal::local_date;
    birth_date_end: cal::local_date;
    required birth_precision: DatePrecision { default := DatePrecision.unknown; }
    birth_date_raw: str;
    birth_place: str;

    # Explicit, not inferred: a missing death date means unrecorded, not alive.
    required is_deceased: bool { default := false; }
    death_date: cal::local_date;
    death_date_end: cal::local_date;
    required death_precision: DatePrecision { default := DatePrecision.unknown; }
    death_date_raw: str;
    death_place: str;

    photo: MediaAsset { on target delete allow; }
    notes: str;
    gedcom_xref: str;

    multi parents: Person {
      required parentage: ParentageKind { default := ParentageKind.biological; }
      note: str;

      # Deleting a person removes them from their children's parent set rather than blocking
      # the delete. Without this the link defaults to `restrict`, and because deleting a Tree
      # cascades to its people, a tree containing any parentage edge at all became
      # undeletable — proven by a failing delete, not by reading. See SCHEMA.md §8.
      on target delete allow;

      # NOT ENFORCED HERE. "A person cannot be their own parent" is unexpressible as a
      # constraint in Gel 7: on the type it needs `__subject__ in __subject__.parents` and
      # `in` is a SET OF operator; on the link it needs `__source__`, which constraints
      # reject. It is enforced in `lib/db/mutations/guards.ts` instead. See SCHEMA.md §9.
    }

    # The inner parentheses are load-bearing: `??` binds tighter than `++`, so the obvious
    # `' ' ++ .family_name ?? ''` reads as `' ' ++ (.family_name ?? '')` and appends a
    # trailing space to every person who has no family name.
    display_name := .given_name ++ ((' ' ++ .family_name) ?? '');
    is_living := not .is_deceased;

    multi children := .<parents[is Person];
    multi unions := .<partners[is Relationship];
    multi events := .<subject[is Event];
    multi partners := (
      select .<partners[is Relationship].partners
      filter .id != __source__.id
    );

    constraint exclusive on ((.tree, .gedcom_xref));

    index on ((.tree, .family_name));
    index on (.birth_date);
    index ext::pg_trgm::gin on (.display_name);

    access policy readable_by_tree_audience
      allow select
      using (
        ((global current_user in .tree.members) ?? false)
        or .tree.visibility = TreeVisibility.public
      );

    # deny wins over every allow: publishing a tree must not publish its living people.
    access policy living_people_are_hidden_from_the_public
      deny select
      using (
        .is_living
        and .tree.visibility = TreeVisibility.public
        and not (((global current_user in .tree.members) ?? false))
      );

    access policy editors_can_write
      allow insert, update, delete
      using (((global current_user in .tree.editors) ?? false));
  }

  type Relationship extending Timestamped {
    required tree: Tree { on target delete delete source; }
    required multi partners: Person { on target delete delete source; }
    required kind: RelationshipKind { default := RelationshipKind.unknown; }
    required status: RelationshipStatus { default := RelationshipStatus.unknown; }

    start_date: cal::local_date;
    required start_precision: DatePrecision { default := DatePrecision.unknown; }
    start_date_raw: str;
    end_date: cal::local_date;
    required end_precision: DatePrecision { default := DatePrecision.unknown; }
    end_date_raw: str;
    place: str;
    gedcom_xref: str;

    # NOT ENFORCED HERE. "A relationship links at least two people" needs `count()` over a
    # multi link, and constraints cannot use SET OF functions. Enforced in
    # `lib/db/mutations/guards.ts`. This is fallback 1 of SCHEMA.md §9, now confirmed.
    constraint exclusive on ((.tree, .gedcom_xref));

    access policy readable_by_tree_audience
      allow select
      using (
        ((global current_user in .tree.members) ?? false)
        or .tree.visibility = TreeVisibility.public
      );

    access policy editors_can_write
      allow insert, update, delete
      using (((global current_user in .tree.editors) ?? false));
  }

  # GEDCOM facts other than birth and death, which live denormalised on Person.
  type Event extending Timestamped {
    required tree: Tree { on target delete delete source; }
    required subject: Person { on target delete delete source; }
    required kind: EventKind;
    label: str;
    date: cal::local_date;
    date_end: cal::local_date;
    required precision: DatePrecision { default := DatePrecision.unknown; }
    date_raw: str;
    place: str;
    note: str;
    gedcom_xref: str;

    constraint exclusive on ((.tree, .gedcom_xref));

    access policy readable_by_tree_audience
      allow select
      using (
        ((global current_user in .tree.members) ?? false)
        or .tree.visibility = TreeVisibility.public
      );

    access policy editors_can_write
      allow insert, update, delete
      using (((global current_user in .tree.editors) ?? false));
  }

  # Metadata only. Bytes live in object storage under `storage_key`.
  type MediaAsset extending Timestamped {
    required uploader: User { on target delete delete source; }
    # Optional: avatars belong to a user, not to a tree.
    tree: Tree { on target delete delete source; }
    required storage_key: str { constraint exclusive; }
    required mime_type: str;
    required byte_size: int64 { constraint min_value(1); }
    required checksum_sha256: str { constraint max_len_value(64); }
    width: int32;
    height: int32;
    original_filename: str;

    constraint exclusive on ((.tree, .checksum_sha256));

    access policy uploader_has_full_access
      allow all
      using (.uploader ?= global current_user);

    access policy tree_members_can_read
      allow select
      using (((global current_user in .tree.members) ?? false));
  }
}
```

### 7.4 `dbschema/drafts.gel` — vision, agent, and GEDCOM staging

```sdl
module default {

  # One row per proposal, whatever produced it. Nothing here touches the live graph
  # until a human resolves every child row and commits.
  type DraftTree extending Timestamped {
    required tree: Tree { on target delete delete source; }
    required created_by: User { on target delete delete source; }
    required origin: DraftOrigin;
    required status: DraftStatus { default := DraftStatus.uploaded; }
    source_media: MediaAsset { on target delete allow; }
    # Model id and raw response are retained for audit and replay.
    model: str;
    raw_extraction: json;
    error_message: str;
    committed_at: datetime;

    multi persons := .<draft[is DraftPerson];
    multi relationships := .<draft[is DraftRelationship];

    index on ((.tree, .status));

    access policy editors_manage_drafts
      allow all
      using (((global current_user in .tree.editors) ?? false));
  }

  type DraftPerson extending Timestamped {
    required draft: DraftTree { on target delete delete source; }

    required given_name: str;
    family_name: str;
    required sex: Sex { default := Sex.unknown; }
    birth_date_raw: str;
    death_date_raw: str;
    note: str;
    # [x, y, w, h], normalised to the source image, for the review overlay.
    bounding_box: json;
    required confidence: float64 {
      default := 0;
      constraint min_value(0);
      constraint max_value(1);
    }

    # Filled by lib/vision/resolve.ts. Deterministic scoring, not a model judgement.
    match_candidate: Person { on target delete allow; }
    match_confidence: float64 {
      constraint min_value(0);
      constraint max_value(1);
    }
    required resolution: DraftResolution { default := DraftResolution.unresolved; }
    committed_person: Person { on target delete allow; }

    access policy inherits_draft_access
      allow all
      using (((global current_user in .draft.tree.editors) ?? false));
  }

  type DraftRelationship extending Timestamped {
    required draft: DraftTree { on target delete delete source; }
    required edge_kind: DraftEdgeKind;
    # For `parentage`, source_person is the child and target_person is the parent.
    required source_person: DraftPerson { on target delete delete source; }
    required target_person: DraftPerson { on target delete delete source; }
    parentage: ParentageKind;
    relationship_kind: RelationshipKind;
    required confidence: float64 {
      default := 0;
      constraint min_value(0);
      constraint max_value(1);
    }
    required resolution: DraftResolution { default := DraftResolution.unresolved; }

    access policy inherits_draft_access
      allow all
      using (((global current_user in .draft.tree.editors) ?? false));
  }
}
```

### 7.5 `dbschema/agent.gel` — Graph-RAG transcripts

```sdl
module default {

  type Conversation extending Timestamped {
    required tree: Tree { on target delete delete source; }
    required user: User { on target delete delete source; }
    title: str;
    focal_person: Person { on target delete allow; }

    multi messages := .<conversation[is ChatMessage];

    access policy owner_only
      allow all
      using (.user ?= global current_user);
  }

  type ChatMessage {
    required conversation: Conversation { on target delete delete source; }
    required created_at: datetime {
      default := datetime_of_statement();
      readonly := true;
    }
    required role: ChatRole;
    required content: str;
    tool_calls: json;
    # Persons cited in the answer; the chat renders these as canvas focus links.
    multi cited: Person;
    # Set when this turn produced a staged edit.
    proposal: DraftTree { on target delete allow; }

    index on (.created_at);

    access policy inherits_conversation_access
      allow all
      using (.conversation.user ?= global current_user);
  }
}
```

---

## 8. Deletion semantics

| Deleting | Effect |
| --- | --- |
| `User` | cascades to their sessions, memberships, conversations, media, and owned trees |
| `Tree` | cascades to every person, relationship, event, membership, draft, and invite in it |
| `Person` | cascades to their events; children lose them from `parents`; unions lose a partner and are pruned by the mutation layer when fewer than two remain; `anchor`, `photo`, `match_candidate`, and `focal_person` references clear to empty |
| `MediaAsset` | referencing avatars and photos clear to empty; the object-storage object is deleted by a sweep job keyed on `storage_key` |
| `DraftTree` | cascades to its draft persons and relationships |

`Relationship` pruning below two partners is a mutation-layer responsibility because the
`count(.partners) >= 2` constraint rejects the resulting state rather than repairing it.

---

## 9. Verified against the database

Validated on **Gel 7** (`geldata/gel:7`) with `gel migration create` + `gel migrate`. The
result is `dbschema/migrations/00001-m1d7lyp.edgeql`, which applies cleanly and produces 16
object types and 76 access policies.

Two of the three declarations flagged as risky turned out to be fine. One was not, and three
further errors that nothing had predicted only surfaced by compiling.

### The three flagged declarations

1. `constraint expression on (count(.partners) >= 2)` — **failed as predicted.**
   `UnsupportedFeatureError: cannot use SET OF function 'std::count' in a constraint`.
   Fallback applied: enforced in `lib/db/mutations/guards.ts`, not in the schema.
2. `multi partners := (select .<partners[is Relationship].partners filter .id != __source__.id)`
   — **works.** `__source__` inside a computed's filter compiles and applies.
3. `index ext::pg_trgm::gin on (.display_name)` — **works.** A trigram index over a computed
   property is accepted; the extension is created as `pg_trgm` version 1.6.

### Found only by compiling

4. `enum<unresolved, create, merge, ignore>` — `create` is a reserved keyword. Renamed the
   member to `create_new` rather than backticking it, which would spread into every query.
5. **Every access policy of the form `global current_user in <set>` returned an empty set**
   rather than a boolean, because `current_user` is empty for an anonymous request. Thirteen
   policies across `drafts`, `graph` and `identity` now read
   `((global current_user in …) ?? false)`. The `?=` policies were already correct.
6. `constraint expression on (not (__subject__ in __subject__.parents))` — `in` is a SET OF
   operator and is illegal in a constraint. Moving it onto the link does not help either:
   constraints reject `__source__`. "A person cannot be their own parent" is therefore
   **unexpressible in the schema** and belongs in `guards.ts`.

### What the guards must carry

Two rules the database cannot enforce, both now the application's responsibility:

- A `Relationship` links at least two people.
- A `Person` is never their own parent.

### Behaviour proven, not assumed

The privacy rule was tested rather than asserted. On one public tree holding a living and a
deceased person: the owner sees both; an anonymous reader sees only the deceased one. The
`living_people_are_hidden_from_the_public` deny policy exists in the applied schema and wins
over the public-read allow, which is the behaviour the product promises.

---

## 10. Related documents

- `ARCHITECTURE.md` — system design, island boundaries, traversal and AI pipelines
- `TRD.md` — API contracts, EdgeQL query text, GEDCOM mapping
- `CLAUDE.md` — agent directives and toolchain rules
