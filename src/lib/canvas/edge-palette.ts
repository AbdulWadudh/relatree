import {
  type EdgeFamily,
  PARENTAGE_KINDS,
  type ParentageKind,
  RELATION_KINDS,
  RELATIONSHIP_KINDS,
  type RelationKind,
  type RelationshipKind,
} from './relation-kinds';

/**
 * The generated edge palette: twelve relations, twelve visibly different colours.
 *
 * Pure, deterministic, dependency-free — a colour is arithmetic on a kind's index in
 * `RELATION_KINDS`, so the server and the client produce byte-identical strings and there is
 * nothing to seed, hash, or cache.
 *
 * ## Why OKLCH and not HSL
 *
 * HSL hue is not perceptually uniform — the same numeric step is a large visual jump in the
 * greens and almost nothing in the blues, so evenly spaced HSL hues are unevenly spaced to the
 * eye. OKLCH is perceptually uniform, and it is already the space every token in `style.css`
 * is written in.
 *
 * ## Why hues are evenly spaced rather than hashed
 *
 * The relation set is closed and known, so the hues are spread at the maximum angular
 * separation the circle allows — 360/12 = 30° — instead of hashed from a string. A hash offers
 * no guarantee that two kinds land anywhere near far apart; even distribution guarantees the
 * best separation available.
 *
 * ## Why chroma varies per hue, and what it costs
 *
 * Lightness is pinned per theme, so no relation is quieter than another. Chroma is **not**:
 * each hue is taken to 90% of the largest chroma sRGB can actually hold at that lightness.
 *
 * That is a reversal, and the reason is arithmetic rather than taste. A single chroma shared by
 * all twelve hues is capped by the *worst* hue — the cyans and greens run out of gamut first —
 * which pins it near 0.10 at any lightness worth using. At 0.10 the palette reads as brick,
 * olive and slate: technically twelve distinct colours, visibly one muted family. Per-hue
 * chroma gives a real palette, and holding lightness fixed is what keeps it from looking like
 * some relations matter more than others.
 *
 * The cost is specific and worth stating: under simulated dichromacy the closest pair falls to
 * ΔE00 ≈ 0.2, against ≈ 1.8 for the flat-chroma version — both far below the ~2.3
 * just-noticeable difference, so neither was ever *safe*, but this is worse. Twelve colours at
 * one lightness cannot be made dichromacy-safe at any chroma; the count is the binding
 * constraint. So colour is not the carrier of meaning here and `edgeSignature` is not
 * decoration: stroke width names the family, the dash pattern names the kind within it, and
 * that is what satisfies WCAG 1.4.1. The 90% margin leaves a little room for displays that
 * clip slightly differently.
 *
 * `HUE_ROTATION` is the rotation that maximised worst-case dichromatic separation for the
 * flat-chroma palette and is kept for stability — recolouring every relation is a change worth
 * making deliberately, not as a side effect. `tests/lib/canvas/edge-palette.test.ts` re-derives
 * every chroma below from the sRGB gamut and re-measures every figure quoted here.
 */

export type EdgeTheme = 'light' | 'dark';

interface ThemeGeometry {
  readonly lightness: number;
  /** Per-hue, index-aligned with `RELATION_KINDS`. 90% of the sRGB ceiling at `lightness`. */
  readonly chroma: readonly number[];
  /** The surface the palette is measured against — `--background` for that theme. */
  readonly surface: string;
}

export const PALETTE_GEOMETRY: Readonly<Record<EdgeTheme, ThemeGeometry>> = {
  /*
   * The lightness is not a taste call either. Swept against the minimum pairwise CIEDE2000 across
   * all 66 pairs, subject to holding 3:1 contrast: 0.63 and 0.71 are the peaks, at ΔE00 13.39 and
   * 13.86. Moving light mode off 0.60 was worth 8% more separation in the yellow-green stretch,
   * which is the crowded part of the circle and the only place the palette looked muddy.
   */
  light: {
    lightness: 0.63,
    chroma: [0.23, 0.14, 0.116, 0.128, 0.178, 0.107, 0.097, 0.12, 0.178, 0.202, 0.265, 0.233],
    surface: 'oklch(1 0 0)',
  },
  dark: {
    lightness: 0.71,
    chroma: [0.164, 0.158, 0.131, 0.145, 0.201, 0.12, 0.109, 0.136, 0.135, 0.153, 0.254, 0.188],
    surface: 'oklch(0.141 0.005 285.823)',
  },
};

/** The fraction of the sRGB chroma ceiling each hue is taken to. */
export const CHROMA_HEADROOM = 0.9;

export const HUE_STEP = 360 / RELATION_KINDS.length;

export const HUE_ROTATION = 25;

const INDEX_BY_KIND: ReadonlyMap<RelationKind, number> = new Map(
  RELATION_KINDS.map((kind, index) => [kind, index]),
);

function indexOf(kind: RelationKind): number {
  const index = INDEX_BY_KIND.get(kind);
  // Unreachable through the type system; reachable through unvalidated stored data, which is
  // why `palette-storage` filters with `isRelationKind` before anything gets here.
  if (index === undefined) throw new Error(`edge-palette: unknown relation kind "${kind}"`);
  return index;
}

export function hueFor(kind: RelationKind): number {
  return (HUE_ROTATION + indexOf(kind) * HUE_STEP) % 360;
}

export function chromaFor(kind: RelationKind, theme: EdgeTheme): number {
  const chroma = PALETTE_GEOMETRY[theme].chroma[indexOf(kind)];
  if (chroma === undefined)
    throw new Error(`edge-palette: no chroma for "${kind}" in ${theme}`);
  return chroma;
}

export function edgeColor(kind: RelationKind, theme: EdgeTheme): string {
  return `oklch(${PALETTE_GEOMETRY[theme].lightness} ${chromaFor(kind, theme)} ${hueFor(kind)})`;
}

export function edgePalette(theme: EdgeTheme): ReadonlyMap<RelationKind, string> {
  return new Map(RELATION_KINDS.map((kind) => [kind, edgeColor(kind, theme)]));
}

/**
 * `parentage:biological` → `--edge-parentage-biological`.
 *
 * Colours reach the canvas as custom properties rather than inline styles so that an override
 * is a style change on one element instead of a re-render of every edge — and so the server can
 * emit the generated defaults while the client changes a variable, keeping the markup identical
 * across hydration.
 */
export function cssVariableName(kind: RelationKind): string {
  return `--edge-${kind.replace(':', '-')}`;
}

export function paletteCustomProperties(theme: EdgeTheme): Record<string, string> {
  return Object.fromEntries(
    RELATION_KINDS.map((kind) => [cssVariableName(kind), edgeColor(kind, theme)]),
  );
}

/**
 * The non-colour channel. Width names the family, dash names the kind.
 *
 * Every dash pattern is distinct within its family and every `(dash, width)` pair is distinct
 * across all twelve, so the full taxonomy is readable in greyscale — which is the only reason a
 * dichromatic reader can tell an adoptive line from a step line at all, and more so now that
 * chroma varies per hue.
 */
export interface EdgeSignature {
  /** An SVG `stroke-dasharray` value. `'none'` is a solid stroke. */
  readonly dash: string;
  readonly width: number;
}

const FAMILY_WIDTH: Readonly<Record<EdgeFamily, number>> = {
  parentage: 2.25,
  partnership: 1.5,
};

const PARENTAGE_DASH: Readonly<Record<ParentageKind, string>> = {
  /** Unbroken descent: the default line, and the only solid one in this family. */
  biological: 'none',
  adoptive: '9 5',
  step: '2 5',
  foster: '12 4 3 4',
  /*
   * Not `1 4`. A one-unit dash is a pinprick: at the 28px the legend swatch gets it read as an
   * empty row, so the pattern meant to distinguish guardianship distinguished nothing.
   */
  guardian: '6 3 2 3',
  surrogate: '14 3 3 3 3 3',
  unknown: '5 5',
};

const PARTNERSHIP_DASH: Readonly<Record<RelationshipKind, string>> = {
  marriage: 'none',
  civil_union: '10 4',
  partnership: '6 4',
  engagement: '3 3',
  unknown: '4 7',
};

/*
 * Built by composing the two per-family tables rather than parsing the prefix back off the
 * kind, so there is no cast from `string` to a kind and no way to add a kind in
 * `relation-kinds.ts` without the record here failing to compile.
 */
const SIGNATURE_BY_KIND: ReadonlyMap<RelationKind, EdgeSignature> = new Map([
  ...PARENTAGE_KINDS.map((name): readonly [RelationKind, EdgeSignature] => [
    `parentage:${name}`,
    { dash: PARENTAGE_DASH[name], width: FAMILY_WIDTH.parentage },
  ]),
  ...RELATIONSHIP_KINDS.map((name): readonly [RelationKind, EdgeSignature] => [
    `partnership:${name}`,
    { dash: PARTNERSHIP_DASH[name], width: FAMILY_WIDTH.partnership },
  ]),
]);

export function edgeSignature(kind: RelationKind): EdgeSignature {
  const signature = SIGNATURE_BY_KIND.get(kind);
  if (signature === undefined) throw new Error(`edge-palette: unknown relation kind "${kind}"`);
  return signature;
}

export function familyWidth(family: EdgeFamily): number {
  return FAMILY_WIDTH[family];
}
