import { useCallback, useEffect, useState } from 'react';
import { PALETTE_SCOPE_ATTRIBUTE } from '@/components/canvas/palette-style';
import type { EdgeTheme } from '@/lib/canvas/edge-palette';
import { cssVariableName, edgeColor } from '@/lib/canvas/edge-palette';
import { asHex } from '@/lib/canvas/palette-audit';
import {
  browserStore,
  type PaletteOverrides,
  readOverrides,
  withOverride,
  withoutOverride,
  writeOverrides,
} from '@/lib/canvas/palette-storage';
import { RELATION_KINDS, type RelationKind } from '@/lib/canvas/relation-kinds';

/**
 * Owns the user's colour overrides, and applies them to the DOM.
 *
 * **Nothing is read from storage during render.** State starts empty, which is exactly what the
 * server rendered, and the stored palette is loaded in an effect. Reading `localStorage` in the
 * component body would produce markup the server could not have produced, and React discards a
 * mismatched tree rather than patching it — so the colour would arrive *later* than it does this
 * way, not sooner.
 *
 * Overrides are applied by setting custom properties on the palette scope element, never by
 * feeding a colour into an edge's props. An inline custom property beats the generated
 * stylesheet, so recolouring one relation is one `setProperty` call and React re-renders
 * nothing — no node, no edge, no path recalculated.
 */

function paletteScope(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return document.querySelector<HTMLElement>(`[${PALETTE_SCOPE_ATTRIBUTE}]`);
}

/**
 * `.dark` has to be an ancestor for the dark tokens to apply (`@custom-variant dark` in
 * `style.css`), so the scope element's own ancestry is the honest test — not a media query,
 * which the app does not use to decide the theme.
 */
function detectTheme(scope: HTMLElement | null): EdgeTheme {
  if (scope === null) return 'light';
  return scope.closest('.dark') === null ? 'light' : 'dark';
}

function applyOverrides(scope: HTMLElement | null, overrides: PaletteOverrides) {
  if (scope === null) return;
  for (const kind of RELATION_KINDS) {
    const property = cssVariableName(kind);
    const color = overrides.get(kind);
    // Removing, not blanking: the generated stylesheet must take over again on a reset.
    if (color === undefined) scope.style.removeProperty(property);
    else scope.style.setProperty(property, color);
  }
}

export interface PaletteController {
  readonly overrides: PaletteOverrides;
  readonly theme: EdgeTheme;
  /** False until the stored palette has been read, so the UI can stay inert during SSR. */
  readonly ready: boolean;
  readonly setColor: (kind: RelationKind, color: string) => void;
  readonly resetKind: (kind: RelationKind) => void;
  readonly resetAll: () => void;
  /** The colour a kind renders in right now: the override if there is one, else the default. */
  readonly colorOf: (kind: RelationKind) => string;
  /**
   * The same colour as `#rrggbb`, for a picker that only speaks hex.
   *
   * Not a convenience: handing `HexColorPicker` the generated `oklch(...)` default left it with a
   * `NaN` internal state that emitted `#NaNNaNNaN` on first touch.
   */
  readonly hexOf: (kind: RelationKind) => string;
}

export function usePaletteOverrides(): PaletteController {
  const [overrides, setOverrides] = useState<PaletteOverrides>(() => new Map());
  const [theme, setTheme] = useState<EdgeTheme>('light');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const scope = paletteScope();
    const stored = readOverrides(browserStore());
    setTheme(detectTheme(scope));
    setOverrides(stored);
    applyOverrides(scope, stored);
    setReady(true);

    /*
     * No theme toggle ships yet, but the palette is per theme, so the audit's warnings would be
     * measured against the wrong surface the moment one lands. Watching the class attribute is
     * cheaper than remembering to come back here.
     */
    if (scope === null || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => setTheme(detectTheme(scope)));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
      subtree: true,
    });
    return () => observer.disconnect();
  }, []);

  /*
   * One path for every change, and it derives from the previous state rather than closing over
   * it: the picker fires `onChange` on every pointer move, so a stale closure would drop
   * intermediate colours and land on whichever one React last rendered with.
   */
  const commit = useCallback((change: (current: PaletteOverrides) => PaletteOverrides) => {
    setOverrides((current) => {
      const next = change(current);
      applyOverrides(paletteScope(), next);
      writeOverrides(browserStore(), next);
      return next;
    });
  }, []);

  const setColor = useCallback(
    (kind: RelationKind, color: string) => {
      /*
       * Refuse anything unparseable rather than storing it. A picker fed a colour it cannot read
       * emits `#NaNNaNNaN`, which looks like a colour to the storage schema's character allowlist,
       * persists, and renders as no stroke at all. Guarding here means one check covers every
       * caller instead of each one remembering.
       */
      if (asHex(color) === null) return;
      commit((current) => withOverride(current, kind, color));
    },
    [commit],
  );

  const resetKind = useCallback(
    (kind: RelationKind) => commit((current) => withoutOverride(current, kind)),
    [commit],
  );

  const resetAll = useCallback(() => commit(() => new Map()), [commit]);

  const colorOf = useCallback(
    (kind: RelationKind) => overrides.get(kind) ?? edgeColor(kind, theme),
    [overrides, theme],
  );

  const hexOf = useCallback(
    (kind: RelationKind) => asHex(colorOf(kind)) ?? '#888888',
    [colorOf],
  );

  return { overrides, theme, ready, setColor, resetKind, resetAll, colorOf, hexOf };
}
