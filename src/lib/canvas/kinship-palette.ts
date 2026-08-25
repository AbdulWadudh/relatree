import { type FamilySide, KINSHIP_CATEGORIES, type KinshipCategory } from '@/lib/relations';
import type { EdgeTheme } from './edge-palette';

/**
 * Colours for the relation badge on a person's card, and for the side-of-family accent.
 *
 * Same generator discipline as `edge-palette.ts` — evenly spaced OKLCH hues, pinned lightness,
 * per-hue chroma at 90% of the sRGB ceiling — over a different closed set. Kept in its own
 * module because it answers a different question and is read by a different component; sharing
 * one table would mean a badge and an edge fighting over the same eleven or twelve hues.
 *
 * ## Why the badge is coloured by category, not by term
 *
 * The badge shows a kinship *term* — *Nana*, *Mausi*, *Bhanja* — and there are dozens of those,
 * far too many to colour. It is coloured by `KinshipCategory` instead, which is the grouping a
 * reader actually scans for: all the grandparents one colour, all the cousins another. *Tau* and
 * *Chacha* are different words for one category and correctly share a colour.
 *
 * A single hue rotation apart from the edge palette's (12° against 25°) and a different
 * lightness keep a badge from being mistaken for a stroke swatch.
 *
 * ## Why the badge is a filled chip and the side is a border
 *
 * Two colour channels on one card need different shapes or they compete. Category fills the
 * badge; the side of the family is a border on the card's inline-start edge. Neither is the sole
 * carrier of anything — the badge's own text names the relation, and the side is derivable from
 * the tree — so this is emphasis rather than encoding, which is the only reason two channels are
 * acceptable at all.
 */

const CATEGORY_ROTATION = 12;
const CATEGORY_STEP = 360 / KINSHIP_CATEGORIES.length;

interface CategoryGeometry {
  readonly inkLightness: number;
  readonly fillLightness: number;
  /** Per-category, index-aligned with `KINSHIP_CATEGORIES`, at 90% of the sRGB ceiling. */
  readonly inkChroma: readonly number[];
  /**
   * Not `inkChroma` scaled by a constant.
   *
   * At the fill's lightness — 0.98 in light mode, nearly white — sRGB holds almost no chroma at
   * all, so scaling the ink's chroma put several fills outside the gamut, where the browser
   * clamps them to something nobody chose. These are each capped at that hue's own ceiling at
   * the fill lightness, which is why they vary so much: the yellows keep 0.053 and the blues get
   * 0.008, because that is genuinely all there is.
   */
  readonly fillChroma: readonly number[];
}

/*
 * Found by search rather than picked: the constraint is that every category's ink clears 4.5:1
 * against its own fill — the text threshold, because the badge is 11px text and 3:1 is only for
 * graphics — while both stay inside sRGB and the ink keeps as much chroma as possible. Light
 * measures 4.52:1 at the worst category, dark 6.70:1.
 */
const CATEGORY_GEOMETRY: Readonly<Record<EdgeTheme, CategoryGeometry>> = {
  light: {
    inkLightness: 0.54,
    fillLightness: 0.98,
    inkChroma: [0.194, 0.14, 0.102, 0.106, 0.163, 0.091, 0.084, 0.113, 0.231, 0.25, 0.212],
    fillChroma: [0.009, 0.009, 0.015, 0.053, 0.031, 0.025, 0.017, 0.009, 0.008, 0.011, 0.012],
  },
  dark: {
    inkLightness: 0.72,
    fillLightness: 0.2,
    inkChroma: [0.161, 0.166, 0.135, 0.142, 0.218, 0.122, 0.112, 0.145, 0.131, 0.168, 0.218],
    fillChroma: [0.072, 0.052, 0.038, 0.039, 0.06, 0.034, 0.031, 0.042, 0.066, 0.084, 0.078],
  },
};

const INDEX_BY_CATEGORY: ReadonlyMap<KinshipCategory, number> = new Map(
  KINSHIP_CATEGORIES.map((category, index) => [category, index]),
);

function indexOf(category: KinshipCategory): number {
  const index = INDEX_BY_CATEGORY.get(category);
  if (index === undefined) throw new Error(`kinship-palette: unknown category "${category}"`);
  return index;
}

export function categoryHue(category: KinshipCategory): number {
  return (CATEGORY_ROTATION + indexOf(category) * CATEGORY_STEP) % 360;
}

function channel(
  category: KinshipCategory,
  theme: EdgeTheme,
  which: 'inkChroma' | 'fillChroma',
): number {
  const chroma = CATEGORY_GEOMETRY[theme][which][indexOf(category)];
  if (chroma === undefined) throw new Error(`kinship-palette: no ${which} for "${category}"`);
  return chroma;
}

export function categoryChroma(category: KinshipCategory, theme: EdgeTheme): number {
  return channel(category, theme, 'inkChroma');
}

/** The badge's text colour: as much chroma as the hue holds, so the term itself carries it. */
export function categoryInk(category: KinshipCategory, theme: EdgeTheme): string {
  const { inkLightness } = CATEGORY_GEOMETRY[theme];
  return `oklch(${inkLightness} ${channel(category, theme, 'inkChroma')} ${categoryHue(category)})`;
}

/** The badge's fill: the same hue, tinting the chip without competing with its own text. */
export function categoryFill(category: KinshipCategory, theme: EdgeTheme): string {
  const { fillLightness } = CATEGORY_GEOMETRY[theme];
  return `oklch(${fillLightness} ${channel(category, theme, 'fillChroma')} ${categoryHue(category)})`;
}

export function categoryVariableNames(category: KinshipCategory): {
  readonly ink: string;
  readonly fill: string;
} {
  return { ink: `--kin-${category}-ink`, fill: `--kin-${category}-fill` };
}

export function kinshipCustomProperties(theme: EdgeTheme): Record<string, string> {
  return Object.fromEntries(
    KINSHIP_CATEGORIES.flatMap((category) => {
      const names = categoryVariableNames(category);
      return [
        [names.ink, categoryInk(category, theme)],
        [names.fill, categoryFill(category, theme)],
      ];
    }),
  );
}

/**
 * The side-of-family accent.
 *
 * Four fixed hues rather than a generated sweep: this set is tiny and its members are
 * conceptually paired (two branches, plus your own line and the people married into it), so
 * legibility beats consistency of method here. Maternal and paternal sit opposite each other on
 * the circle, which is the whole point of the channel.
 */
const SIDE_HUE: Readonly<Record<FamilySide, number | null>> = {
  maternal: 350,
  paternal: 235,
  own: 155,
  partner: 60,
  // No accent at all: an unplaced person should look unplaced, not like a fifth branch.
  unplaced: null,
};

export function sideAccent(side: FamilySide, theme: EdgeTheme): string | null {
  const hue = SIDE_HUE[side];
  if (hue === null) return null;
  const lightness = theme === 'light' ? 0.62 : 0.72;
  return `oklch(${lightness} 0.14 ${hue})`;
}

export function sideVariableName(side: FamilySide): string {
  return `--side-${side}`;
}

/* Listed rather than derived from `Object.keys`, which would only be `string[]` and need a cast. */
const FAMILY_SIDES: readonly FamilySide[] = [
  'own',
  'partner',
  'maternal',
  'paternal',
  'unplaced',
];

export function sideCustomProperties(theme: EdgeTheme): Record<string, string> {
  const entries: [string, string][] = [];
  for (const side of FAMILY_SIDES) {
    const accent = sideAccent(side, theme);
    if (accent === null) continue;
    entries.push([sideVariableName(side), accent]);
  }
  return Object.fromEntries(entries);
}
