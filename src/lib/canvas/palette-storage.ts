import { z } from 'zod';
import { cssVariableName, type EdgeTheme, edgeColor } from './edge-palette';
import { isRelationKind, RELATION_KINDS, type RelationKind } from './relation-kinds';

/**
 * Client-side persistence for the user's edge-colour overrides.
 *
 * Three rules shape every function here.
 *
 * **Nothing in this module may be called during render.** Reading `localStorage` in a component
 * body produces markup the server could not have produced, and React does not patch that up —
 * it throws the tree away and re-renders on the client, which is both slower and a real
 * behavioural difference. The server renders the generated defaults; an override is applied
 * after mount by writing a custom property, which is a style change rather than a re-render.
 *
 * **Corrupt data loses silently.** A palette is a preference, not a document. Anything that
 * fails to parse, or names a relation kind that no longer exists, is dropped and the generated
 * default takes over. Throwing here would take the whole canvas down over a colour.
 *
 * **The key is versioned.** `RELATREE_PALETTE_V1`: the schema below is a shape stored on other
 * people's machines, so it can never be edited in place. A change means a new version and a
 * deliberate decision about what happens to the old one.
 *
 * Server-side persistence — per user or per tree in Gel — is deliberately not here. It needs a
 * schema change, so it is out of scope for this slice and named as deferred in the changelog.
 */

export const STORAGE_KEY = 'RELATREE_PALETTE_V1';

/**
 * Any CSS colour the browser will accept, bounded in length.
 *
 * Deliberately not a hex-only pattern: the generated defaults are `oklch(…)`, so a stored
 * value has to be able to hold one, and a user override arrives from the picker as hex. The
 * value is never interpolated into markup — it is assigned to a custom property through the
 * CSSOM, which drops anything the parser rejects — so the check that matters is the length
 * bound and the character allowlist, not a full colour grammar re-implemented in a regex.
 */
const colorSchema = z
  .string()
  .min(3)
  .max(64)
  .regex(/^[a-zA-Z0-9#(),.%/\s-]+$/, 'unsupported characters in colour value');

const storedPaletteSchema = z.object({
  version: z.literal(1),
  /*
   * `catchall` rather than a key-per-kind record: an unknown key must be dropped, not rejected,
   * or a palette saved by a newer build would wipe every colour the user chose in this one.
   */
  colors: z.record(z.string(), colorSchema),
});

export type StoredPalette = z.infer<typeof storedPaletteSchema>;

export type PaletteOverrides = ReadonlyMap<RelationKind, string>;

/**
 * A `Storage`-shaped dependency, so this module is testable without a DOM and cannot reach for
 * a global that does not exist during SSR.
 */
export interface PaletteStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** `undefined` on the server, and on a client whose storage is disabled or full. */
export function browserStore(): PaletteStore | undefined {
  try {
    if (typeof globalThis.localStorage === 'undefined') return undefined;
    return globalThis.localStorage;
  } catch {
    // Reading `localStorage` itself throws when cookies are blocked entirely.
    return undefined;
  }
}

/**
 * Reads and validates the stored palette.
 *
 * Every failure path returns an empty map. A relation kind that is no longer in the taxonomy is
 * dropped rather than crashed on, which is the case that matters when the schema's enums grow
 * or shrink between deploys.
 */
export function readOverrides(store: PaletteStore | undefined): PaletteOverrides {
  if (store === undefined) return new Map();

  let raw: string | null;
  try {
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return new Map();
  }
  if (raw === null || raw.length === 0) return new Map();

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return new Map();
  }

  const result = storedPaletteSchema.safeParse(parsed);
  if (!result.success) return new Map();

  const overrides = new Map<RelationKind, string>();
  for (const [key, value] of Object.entries(result.data.colors)) {
    if (!isRelationKind(key)) continue;
    overrides.set(key, value);
  }
  return overrides;
}

/** Writing is best-effort: a full or blocked quota must not break recolouring the canvas. */
export function writeOverrides(store: PaletteStore | undefined, overrides: PaletteOverrides) {
  if (store === undefined) return;
  try {
    if (overrides.size === 0) {
      store.removeItem(STORAGE_KEY);
      return;
    }
    const payload: StoredPalette = {
      version: 1,
      colors: Object.fromEntries(overrides),
    };
    store.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Nothing to recover: the colour is already applied in the DOM, it just will not persist.
  }
}

export function withOverride(
  overrides: PaletteOverrides,
  kind: RelationKind,
  color: string,
): PaletteOverrides {
  return new Map(overrides).set(kind, color);
}

export function withoutOverride(
  overrides: PaletteOverrides,
  kind: RelationKind,
): PaletteOverrides {
  const next = new Map(overrides);
  next.delete(kind);
  return next;
}

/** The colour a kind actually renders in: the override if there is one, else the default. */
export function resolveColor(
  kind: RelationKind,
  theme: EdgeTheme,
  overrides: PaletteOverrides,
): string {
  return overrides.get(kind) ?? edgeColor(kind, theme);
}

/**
 * The custom properties to write onto the canvas container after mount.
 *
 * Only overridden kinds are listed. An empty result means "the server's declarations are
 * already correct", so the common case touches no styles at all.
 */
export function overrideCustomProperties(
  overrides: PaletteOverrides,
): ReadonlyMap<string, string> {
  const properties = new Map<string, string>();
  for (const kind of RELATION_KINDS) {
    const color = overrides.get(kind);
    if (color === undefined) continue;
    properties.set(cssVariableName(kind), color);
  }
  return properties;
}
