import { describe, expect, test } from 'bun:test';
import {
  CHROMA_HEADROOM,
  chromaFor,
  cssVariableName,
  edgeColor,
  edgePalette,
  edgeSignature,
  HUE_ROTATION,
  HUE_STEP,
  hueFor,
  PALETTE_GEOMETRY,
  paletteCustomProperties,
} from '@/lib/canvas/edge-palette';
import {
  asHex,
  isDisplayable,
  MIN_CONTRAST_SURFACE,
  MIN_DISTANCE_NORMAL,
  MIN_DISTANCE_SIMULATED,
  maxChromaInSrgb,
  pairwiseDistances,
  surfaceContrast,
  type VisionModel,
} from '@/lib/canvas/palette-audit';
import {
  familyOf,
  isRelationKind,
  RELATION_KINDS,
  relationLabel,
} from '@/lib/canvas/relation-kinds';

const THEMES = ['light', 'dark'] as const;

/*
 * Thresholds are documented on the constants in `palette-audit.ts`. In short: ΔE00 10 under
 * normal vision (far above the ~2.3 JND); ΔE00 1.7 under simulated dichromacy, which is the
 * measured ceiling for twelve colours at fixed lightness and chroma rather than a safe figure,
 * and is asserted only so a regression cannot make it worse; 3:1 contrast, the WCAG 1.4.11
 * non-text threshold that governs a stroke.
 */

describe('the relation set is the closed set from the schema', () => {
  test('twelve kinds: seven parentage, five partnership', () => {
    expect(RELATION_KINDS).toHaveLength(12);
    expect(RELATION_KINDS.filter((k) => familyOf(k) === 'parentage')).toHaveLength(7);
    expect(RELATION_KINDS.filter((k) => familyOf(k) === 'partnership')).toHaveLength(5);
  });

  test('the two "unknown" members stay distinct kinds', () => {
    expect(RELATION_KINDS).toContain('parentage:unknown');
    expect(RELATION_KINDS).toContain('partnership:unknown');
    expect(edgeColor('parentage:unknown', 'light')).not.toBe(
      edgeColor('partnership:unknown', 'light'),
    );
  });

  test('isRelationKind rejects anything not in the set', () => {
    expect(isRelationKind('parentage:biological')).toBe(true);
    expect(isRelationKind('biological')).toBe(false);
    expect(isRelationKind('parentage:invented')).toBe(false);
    expect(isRelationKind(null)).toBe(false);
    expect(isRelationKind(42)).toBe(false);
  });
});

describe('hues are evenly spread at maximum angular separation', () => {
  test('the step is 360/12 and every kind has its own hue', () => {
    expect(HUE_STEP).toBe(30);
    const hues = RELATION_KINDS.map(hueFor);
    expect(new Set(hues).size).toBe(RELATION_KINDS.length);
  });

  test('consecutive kinds are exactly one step apart, starting at the rotation', () => {
    const hues = RELATION_KINDS.map(hueFor);
    expect(hues[0]).toBe(HUE_ROTATION);
    for (let i = 1; i < hues.length; i += 1) {
      const previous = hues[i - 1];
      const current = hues[i];
      expect(previous).toBeDefined();
      expect(current).toBeDefined();
      if (previous === undefined || current === undefined) continue;
      expect((current - previous + 360) % 360).toBeCloseTo(HUE_STEP, 10);
    }
  });

  test('lightness is held constant across a theme, so no relation reads as quieter', () => {
    for (const theme of THEMES) {
      const { lightness } = PALETTE_GEOMETRY[theme];
      for (const kind of RELATION_KINDS) {
        expect(edgeColor(kind, theme)).toBe(
          `oklch(${lightness} ${chromaFor(kind, theme)} ${hueFor(kind)})`,
        );
      }
    }
  });

  test('every chroma is 90% of what sRGB actually holds at that lightness and hue', () => {
    /*
     * The baked table in `edge-palette.ts` is re-derived here rather than trusted. It exists so
     * the generator can stay dependency-free, which means nothing in the generator can check it —
     * this is the only thing standing between a mistyped digit and a silently duller palette.
     */
    for (const theme of THEMES) {
      const { lightness } = PALETTE_GEOMETRY[theme];
      for (const kind of RELATION_KINDS) {
        const ceiling = maxChromaInSrgb(lightness, hueFor(kind));
        expect(
          chromaFor(kind, theme),
          `${kind} in ${theme}: ceiling ${ceiling.toFixed(4)}`,
        ).toBeCloseTo(ceiling * CHROMA_HEADROOM, 3);
      }
    }
  });

  test('every colour is inside sRGB, so nothing is silently clamped by the browser', () => {
    for (const theme of THEMES) {
      for (const kind of RELATION_KINDS) {
        expect(isDisplayable(edgeColor(kind, theme)), `${kind} in ${theme}`).toBe(true);
      }
    }
  });
});

describe('pairwise separation under normal vision', () => {
  for (const theme of THEMES) {
    test(`${theme}: every pair exceeds ΔE00 ${MIN_DISTANCE_NORMAL}`, () => {
      const pairs = pairwiseDistances(edgePalette(theme), 'normal');
      expect(pairs).toHaveLength(66);
      const worst = pairs.reduce((a, b) => (a.distance <= b.distance ? a : b));
      expect(
        worst.distance,
        `closest pair: ${relationLabel(worst.a)} / ${relationLabel(worst.b)} at ΔE00 ${worst.distance.toFixed(2)}`,
      ).toBeGreaterThanOrEqual(MIN_DISTANCE_NORMAL);
    });
  }
});

describe('pairwise separation under simulated colour vision deficiency', () => {
  const SIMULATED: readonly VisionModel[] = ['deuteranopia', 'protanopia'];

  for (const theme of THEMES) {
    for (const vision of SIMULATED) {
      test(`${theme} / ${vision}: every pair exceeds ΔE00 ${MIN_DISTANCE_SIMULATED}`, () => {
        const pairs = pairwiseDistances(edgePalette(theme), vision);
        expect(pairs).toHaveLength(66);
        const worst = pairs.reduce((a, b) => (a.distance <= b.distance ? a : b));
        expect(
          worst.distance,
          `closest pair under ${vision}: ${relationLabel(worst.a)} / ${relationLabel(worst.b)} at ΔE00 ${worst.distance.toFixed(2)}`,
        ).toBeGreaterThanOrEqual(MIN_DISTANCE_SIMULATED);
      });
    }
  }

  test('the dichromatic floor is genuinely below the just-noticeable difference', () => {
    /*
     * Asserted rather than merely commented, so the honest limitation stays true. If a future
     * change ever pushes every simulated pair past the ~2.3 JND, this fails and the claim in
     * `edge-palette.ts` — that colour cannot carry meaning here — has to be revisited along
     * with the dash channel that exists because of it.
     */
    const floors = THEMES.flatMap((theme) =>
      (['deuteranopia', 'protanopia'] as const).map((vision) =>
        Math.min(...pairwiseDistances(edgePalette(theme), vision).map((p) => p.distance)),
      ),
    );
    expect(Math.min(...floors)).toBeLessThan(2.3);
  });
});

describe('contrast against the canvas surface', () => {
  /*
   * Both canvas surfaces are covered, each by the palette that actually renders on it. A single
   * palette cannot serve both: the light palette clears 3:1 on the dark surface as well, but
   * the dark palette measures about 2.1:1 on white, which is precisely why the custom
   * properties are re-declared under `.dark` instead of being emitted once.
   */
  for (const theme of THEMES) {
    test(`${theme}: every colour clears ${MIN_CONTRAST_SURFACE}:1 against ${PALETTE_GEOMETRY[theme].surface}`, () => {
      for (const kind of RELATION_KINDS) {
        const ratio = surfaceContrast(edgeColor(kind, theme), theme);
        expect(ratio, `${relationLabel(kind)} in ${theme}`).toBeGreaterThanOrEqual(
          MIN_CONTRAST_SURFACE,
        );
      }
    });
  }
});

describe('the non-colour channel', () => {
  test('every (dash, width) signature is distinct across all twelve kinds', () => {
    const signatures = RELATION_KINDS.map((kind) => {
      const { dash, width } = edgeSignature(kind);
      return `${dash}@${width}`;
    });
    expect(new Set(signatures).size).toBe(RELATION_KINDS.length);
  });

  test('dash patterns are distinct within each family, so greyscale still reads', () => {
    for (const family of ['parentage', 'partnership'] as const) {
      const dashes = RELATION_KINDS.filter((kind) => familyOf(kind) === family).map(
        (kind) => edgeSignature(kind).dash,
      );
      expect(new Set(dashes).size).toBe(dashes.length);
    }
  });

  test('width names the family', () => {
    const parentage = edgeSignature('parentage:biological').width;
    const partnership = edgeSignature('partnership:marriage').width;
    expect(parentage).not.toBe(partnership);
    for (const kind of RELATION_KINDS) {
      const expected = familyOf(kind) === 'parentage' ? parentage : partnership;
      expect(edgeSignature(kind).width, `width for ${kind}`).toBe(expected);
    }
  });
});

describe('output is deterministic', () => {
  test('repeated calls are byte-identical', () => {
    for (const theme of THEMES) {
      for (const kind of RELATION_KINDS) {
        const first = edgeColor(kind, theme);
        for (let i = 0; i < 5; i += 1) expect(edgeColor(kind, theme)).toBe(first);
      }
      expect(paletteCustomProperties(theme)).toEqual(paletteCustomProperties(theme));
    }
  });

  test('nothing depends on insertion order or iteration order', () => {
    const forwards = [...edgePalette('light').entries()];
    const backwards = [...RELATION_KINDS].reverse().map((kind) => edgeColor(kind, 'light'));
    expect(forwards.map(([, color]) => color).reverse()).toEqual(backwards);
  });

  test('custom property names are stable and kebab-cased', () => {
    expect(cssVariableName('parentage:biological')).toBe('--edge-parentage-biological');
    expect(cssVariableName('partnership:civil_union')).toBe('--edge-partnership-civil_union');
    const properties = paletteCustomProperties('dark');
    expect(Object.keys(properties)).toHaveLength(RELATION_KINDS.length);
    for (const kind of RELATION_KINDS) {
      expect(properties[cssVariableName(kind)]).toBe(edgeColor(kind, 'dark'));
    }
  });
});

describe('labels', () => {
  test('read as a relation, not as an enum member', () => {
    expect(relationLabel('parentage:biological')).toBe('Biological parent');
    expect(relationLabel('parentage:step')).toBe('Step parent');
    expect(relationLabel('partnership:civil_union')).toBe('Civil union partner');
    expect(relationLabel('partnership:marriage')).toBe('Marriage partner');
  });
});

describe('hex conversion for the picker', () => {
  /*
   * `HexColorPicker` parses hex and nothing else. Feeding it a generated `oklch(...)` default left
   * its internal state as NaN and the first interaction emitted `#NaNNaNNaN`, which passed the
   * storage schema's character allowlist, persisted, and rendered the stroke as `none`. These lock
   * both halves of that fix: the conversion in, and the rejection out.
   */
  test('every generated default converts to a real six-digit hex', () => {
    for (const theme of THEMES) {
      for (const kind of RELATION_KINDS) {
        const hex = asHex(edgeColor(kind, theme));
        expect(hex, `${kind} in ${theme}`).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });

  test('an unparseable colour converts to null rather than to a NaN hex', () => {
    expect(asHex('not a colour')).toBeNull();
    expect(asHex('')).toBeNull();
    expect(asHex('#NaNNaNNaN')).toBeNull();
    expect(asHex('oklch(nonsense)')).toBeNull();
  });

  test('hex round-trips through itself', () => {
    expect(asHex('#0a5cff')).toBe('#0a5cff');
  });
});
