/**
 * The edge taxonomy, mirroring `dbschema/common.gel:17-27`.
 *
 * Pure data. Kept out of `edge-palette.ts` so the palette, the router, and the edge components
 * can all agree on the taxonomy without one of them owning it — and so a schema change shows up
 * as one failing comparison here rather than three drifting copies.
 *
 * A relation kind is `family:kind`, not a bare kind, because the two enums collide:
 * `parentage:unknown` and `partnership:unknown` are different relationships that happen to
 * share a word, and an undifferentiated `'unknown'` would silently give them one colour.
 */

/** `ParentageKind` in the schema. Directed: a descent line. */
export const PARENTAGE_KINDS = [
  'biological',
  'adoptive',
  'step',
  'foster',
  'guardian',
  'surrogate',
  'unknown',
] as const;

/** `RelationshipKind` in the schema. Undirected: a union. */
export const RELATIONSHIP_KINDS = [
  'marriage',
  'civil_union',
  'partnership',
  'engagement',
  'unknown',
] as const;

/**
 * `RelationshipStatus` in the schema.
 *
 * Deliberately not part of the colour taxonomy. Status qualifies a union rather than naming a
 * different one, so it rides the marker channel — a dissolved union gets the genealogical
 * double tick at its midpoint — and leaves hue free to mean exactly one thing.
 */
export const RELATIONSHIP_STATUSES = [
  'active',
  'separated',
  'divorced',
  'annulled',
  'widowed',
  'unknown',
] as const;

export type ParentageKind = (typeof PARENTAGE_KINDS)[number];
export type RelationshipKind = (typeof RELATIONSHIP_KINDS)[number];
export type RelationshipStatus = (typeof RELATIONSHIP_STATUSES)[number];

export type EdgeFamily = 'parentage' | 'partnership';

export type RelationKind = `parentage:${ParentageKind}` | `partnership:${RelationshipKind}`;

/**
 * Every relation kind, in a fixed order.
 *
 * The order is the contract: it decides which hue each kind receives, so appending a kind is
 * safe and reordering silently recolours the whole canvas. Parentage first, because descent is
 * the spine of the graph and unions hang off it.
 */
export const RELATION_KINDS: readonly RelationKind[] = [
  ...PARENTAGE_KINDS.map((kind): RelationKind => `parentage:${kind}`),
  ...RELATIONSHIP_KINDS.map((kind): RelationKind => `partnership:${kind}`),
];

const RELATION_KIND_SET: ReadonlySet<string> = new Set<string>(RELATION_KINDS);

export function isRelationKind(value: unknown): value is RelationKind {
  return typeof value === 'string' && RELATION_KIND_SET.has(value);
}

export function familyOf(kind: RelationKind): EdgeFamily {
  return kind.startsWith('parentage:') ? 'parentage' : 'partnership';
}

function readableKind(kind: RelationKind): string {
  const [, name] = kind.split(':');
  const words = (name ?? '').replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** "Adoptive parent", "Civil union partner". What a legend row and a swatch's label read. */
export function relationLabel(kind: RelationKind): string {
  const suffix = familyOf(kind) === 'parentage' ? 'parent' : 'partner';
  return `${readableKind(kind)} ${suffix}`;
}

/**
 * The same relationship named from one end of it.
 *
 * A stored parentage row is one edge and two statements: Meera is Rohan's step parent, and Rohan
 * is Meera's step child. A list of someone's relationships has to say the one that is true from
 * where the reader is standing, or every row reads backwards for half of them. A partnership is
 * symmetric and needs no such care.
 */
export function relationLabelFrom(kind: RelationKind, end: 'source' | 'target'): string {
  if (familyOf(kind) === 'partnership') return `${readableKind(kind)} partner`;
  return `${readableKind(kind)} ${end === 'source' ? 'parent' : 'child'}`;
}

/** A union whose status is anything but active or unknown is drawn as dissolved. */
export function isDissolved(status: RelationshipStatus): boolean {
  return status !== 'active' && status !== 'unknown';
}
