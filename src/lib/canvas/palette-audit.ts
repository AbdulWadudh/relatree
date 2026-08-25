import type { Color } from 'culori/fn';
import {
  converter,
  differenceCiede2000,
  filterDeficiencyDeuter,
  filterDeficiencyProt,
  formatHex,
  inGamut,
  modeLab,
  modeLab65,
  modeLrgb,
  modeOklab,
  modeOklch,
  modeRgb,
  modeXyz50,
  modeXyz65,
  useMode,
  wcagContrast,
} from 'culori/fn';
import { type EdgeTheme, edgeColor, PALETTE_GEOMETRY } from './edge-palette';
import { RELATION_KINDS, type RelationKind, relationLabel } from './relation-kinds';

/**
 * Colour measurement: perceptual distance, dichromacy simulation, and contrast.
 *
 * Split from `edge-palette.ts` on purpose. Generating the palette is arithmetic on a hue and
 * needs no dependency; *judging* a colour needs CIEDE2000 and the Machado et al. (2009)
 * deficiency matrices, which are exactly the kind of published colour science that should not
 * be transcribed by hand. So the generator stays dependency-free and the auditor carries the
 * one dependency.
 *
 * The same functions serve two callers, which is why this is a module and not test-only code:
 * the palette test measures the generated defaults, and the picker island measures whatever
 * colour the user just chose. A warning the user sees and a threshold the suite enforces must
 * come from one implementation, or they will disagree.
 *
 * Imported from `culori/fn` rather than `culori`: the package's default entry point registers
 * every colour space as a side effect, and only these seven are needed. `lab65` is required
 * because `differenceCiede2000` converts through it, and `lrgb` because the deficiency filters
 * work in linear light.
 */

useMode(modeRgb);
useMode(modeLrgb);
useMode(modeXyz50);
useMode(modeXyz65);
useMode(modeLab);
useMode(modeLab65);
useMode(modeOklab);
useMode(modeOklch);

const toRgb = converter('rgb');
const toLab65 = converter('lab65');
const toOklch = converter('oklch');
const difference = differenceCiede2000();
const insideSrgb = inGamut('rgb');

export type VisionModel = 'normal' | 'deuteranopia' | 'protanopia';

/*
 * The deficiency filters take a parsed colour, not a CSS string, and they work in sRGB — so a
 * string has to be parsed to `rgb` before simulation and converted to `lab65` afterwards,
 * because that is the space CIEDE2000 measures in.
 */
type DeficiencyFilter = <C extends Color>(color: C) => C;

const DEFICIENCY: Readonly<Record<Exclude<VisionModel, 'normal'>, DeficiencyFilter>> = {
  deuteranopia: filterDeficiencyDeuter(1),
  protanopia: filterDeficiencyProt(1),
};

function asMeasurable(color: string, vision: VisionModel) {
  if (vision === 'normal') return toLab65(color);
  const parsed = toRgb(color);
  // An unparseable colour has no measurable distance. Callers surface that as a warning.
  if (parsed === undefined) return undefined;
  return toLab65(DEFICIENCY[vision](parsed));
}

/**
 * ## Thresholds, and what each one is for
 *
 * `MIN_DISTANCE_NORMAL` — ΔE00 10. Far above the ~2.3 just-noticeable difference, and above
 * the ~5 at which two colours read as unrelated rather than as shades of each other. The
 * generated palette measures 12.37 (light) and 12.57 (dark).
 *
 * `MIN_DISTANCE_SIMULATED` — ΔE00 0.15. This is far **below** the JND and is emphatically not a
 * claim of dichromacy safety. Twelve colours at one lightness cannot be made dichromacy-safe at
 * any chroma, and taking each hue to its own gamut ceiling — the change that made the palette
 * actually colourful rather than a wall of brick and olive — moved the worst simulated pair from
 * ΔE00 ≈ 1.8 down to ≈ 0.19. The floor is asserted purely as a regression tripwire, so a future
 * change cannot quietly make it worse still. Distinguishability for those readers is carried
 * entirely by `edgeSignature` — stroke width and dash pattern — and never by hue.
 *
 * `MIN_CONTRAST_SURFACE` — 3:1, WCAG 1.4.11 non-text contrast, which is the criterion that
 * governs a graphical object such as a stroke. Not 4.5:1: that is the text threshold, and
 * holding a 1.5px line to it would force the palette so dark on white that hue separation
 * collapses. Measured 3.68 (light) and 8.45 (dark).
 *
 * `MIN_CONTRAST_BADGE_TEXT` — 4.5:1. The relation badge *is* text, at 11px, so it takes the text
 * threshold rather than the graphics one.
 */
export const MIN_DISTANCE_NORMAL = 10;
export const MIN_DISTANCE_SIMULATED = 0.15;
export const MIN_CONTRAST_SURFACE = 3;
export const MIN_CONTRAST_BADGE_TEXT = 4.5;

/** `NaN` when either colour cannot be parsed, which callers must treat as "unknown". */
export function perceptualDistance(a: string, b: string, vision: VisionModel): number {
  const left = asMeasurable(a, vision);
  const right = asMeasurable(b, vision);
  if (left === undefined || right === undefined) return Number.NaN;
  return difference(left, right);
}

export function surfaceContrast(color: string, theme: EdgeTheme): number {
  return wcagContrast(color, PALETTE_GEOMETRY[theme].surface);
}

export function contrastBetween(a: string, b: string): number {
  return wcagContrast(a, b);
}

/**
 * A colour as `#rrggbb`, or null when it cannot be parsed.
 *
 * `react-colorful`'s `HexColorPicker` parses hex and nothing else. Handing it the generated
 * `oklch(...)` default left its internal HSVA as `NaN`, and the first interaction emitted
 * `#NaNNaNNaN` — which passed the storage schema's character allowlist, persisted, and rendered the
 * stroke as `none`. Converting on the way in and validating on the way out closes both halves.
 */
export function asHex(color: string): string | null {
  const parsed = toRgb(color);
  if (parsed === undefined) return null;
  const hex = formatHex(parsed);
  return hex === undefined || hex.includes('NaN') ? null : hex;
}

/** False when a browser would clamp the colour to something nobody chose. */
export function isDisplayable(color: string): boolean {
  const parsed = toOklch(color);
  return parsed !== undefined && insideSrgb(parsed);
}

/**
 * The largest chroma sRGB holds at this lightness and hue.
 *
 * Binary search rather than a formula: the sRGB gamut's boundary in OKLCH has no closed form, and
 * 48 halvings resolve it far finer than the three decimals the palette tables are written to.
 * This is what the palette's baked chroma values are checked against — the generator cannot
 * verify itself without taking on the dependency it deliberately avoids.
 */
export function maxChromaInSrgb(lightness: number, hue: number): number {
  let low = 0;
  let high = 0.5;
  for (let i = 0; i < 48; i += 1) {
    const mid = (low + high) / 2;
    if (insideSrgb({ mode: 'oklch', l: lightness, c: mid, h: hue })) low = mid;
    else high = mid;
  }
  return low;
}

export interface KindDistance {
  readonly a: RelationKind;
  readonly b: RelationKind;
  readonly distance: number;
}

/** Every unordered pair, so a caller can assert on the minimum or report the offenders. */
export function pairwiseDistances(
  colors: ReadonlyMap<RelationKind, string>,
  vision: VisionModel,
): readonly KindDistance[] {
  const entries = [...colors.entries()];
  const out: KindDistance[] = [];
  for (let i = 0; i < entries.length; i += 1) {
    for (let j = i + 1; j < entries.length; j += 1) {
      const left = entries[i];
      const right = entries[j];
      if (left === undefined || right === undefined) continue;
      out.push({
        a: left[0],
        b: right[0],
        distance: perceptualDistance(left[1], right[1], vision),
      });
    }
  }
  return out;
}

export type PaletteWarning =
  | { readonly kind: 'contrast'; readonly ratio: number; readonly message: string }
  | {
      readonly kind: 'collision';
      readonly against: RelationKind;
      readonly vision: VisionModel;
      readonly distance: number;
      readonly message: string;
    }
  | { readonly kind: 'unreadable'; readonly message: string };

/**
 * Judges a colour the user has just chosen, against the palette it will sit in.
 *
 * Advisory by design. Every return value is a warning, never a veto: a person recolouring
 * their own family tree is allowed to make a choice this function disagrees with, and the one
 * thing the picker must not do is refuse it. The threshold for a *collision* warning is the JND
 * rather than `MIN_DISTANCE_SIMULATED`, because here the question is "can you tell these
 * apart", not "has the generated palette regressed".
 */
const JND = 2.3;

export function auditChoice(
  kind: RelationKind,
  color: string,
  theme: EdgeTheme,
  overrides: ReadonlyMap<RelationKind, string>,
): readonly PaletteWarning[] {
  const warnings: PaletteWarning[] = [];

  const ratio = surfaceContrast(color, theme);
  if (!Number.isFinite(ratio)) {
    return [
      {
        kind: 'unreadable',
        message: 'That colour could not be read. The generated default is still in use.',
      },
    ];
  }
  if (ratio < MIN_CONTRAST_SURFACE) {
    warnings.push({
      kind: 'contrast',
      ratio,
      message: `Contrast against the canvas is ${ratio.toFixed(1)}:1, below the ${MIN_CONTRAST_SURFACE}:1 needed to stay visible. It will be hard to see in ${theme} mode.`,
    });
  }

  for (const other of RELATION_KINDS) {
    if (other === kind) continue;
    const against = overrides.get(other) ?? edgeColor(other, theme);
    for (const vision of ['normal', 'deuteranopia', 'protanopia'] as const) {
      const distance = perceptualDistance(color, against, vision);
      // NaN fails both comparisons, so guard explicitly rather than warning about a colour
      // that could not be measured at all — `unreadable` already covered that case.
      if (!Number.isFinite(distance) || distance >= JND) continue;
      warnings.push({
        kind: 'collision',
        against: other,
        vision,
        distance,
        message:
          vision === 'normal'
            ? `Too close to ${relationLabel(other)} to tell apart.`
            : `Indistinguishable from ${relationLabel(other)} for readers with ${vision}.`,
      });
      // One warning per clashing relation is enough; three say the same thing.
      break;
    }
  }

  return warnings;
}
