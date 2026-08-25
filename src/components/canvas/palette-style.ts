import { cssVariableName, type EdgeTheme, edgeColor } from '@/lib/canvas/edge-palette';
import { kinshipCustomProperties, sideCustomProperties } from '@/lib/canvas/kinship-palette';
import { RELATION_KINDS } from '@/lib/canvas/relation-kinds';

/**
 * The generated palette as a stylesheet, emitted by the server.
 *
 * Two rules, both derived from `edge-palette.ts`, so the light and dark palettes are never
 * transcribed into `style.css` by hand and cannot drift from the generator the tests measure.
 * A `<style>` element rather than inline styles on the surface, because a per-theme value needs
 * a selector — `.dark` — and an inline style has no variants.
 *
 * This also leaves the inline `style` attribute on the surface free, which is what a user
 * override writes to: an inline declaration beats both rules below, so applying an override is
 * one `setProperty` call and no re-render.
 */

/**
 * The attribute the custom properties are declared on.
 *
 * Deliberately not `data-canvas-surface`: that one already carries `touch-action: none` in
 * `style.css`, because the React Flow viewport owns the pointer. The palette has to scope an
 * ancestor of both the canvas *and* the legend and picker beside it, and putting those inside a
 * `touch-action: none` subtree would stop the panel scrolling on a phone.
 */
export const PALETTE_SCOPE_ATTRIBUTE = 'data-edge-palette';
export const PALETTE_STYLE_ID = 'relatree-edge-palette';

/*
 * Three families of custom property, one rule. The edge palette colours the strokes, the kinship
 * palette colours the relation badge on each card, and the side palette colours the avatar ring.
 * All three are generated, so none of them is transcribed into `style.css` by hand.
 */
function rule(selector: string, theme: EdgeTheme): string {
  const declarations = [
    ...RELATION_KINDS.map((kind) => [cssVariableName(kind), edgeColor(kind, theme)] as const),
    ...Object.entries(kinshipCustomProperties(theme)),
    ...Object.entries(sideCustomProperties(theme)),
  ]
    .map(([name, value]) => `  ${name}: ${value};`)
    .join('\n');
  return `${selector} {\n${declarations}\n}`;
}

/**
 * Deterministic, and safe to inject as raw CSS: every value is produced by `edgeColor` from a
 * closed set of kinds, so nothing user-supplied reaches the stylesheet. User overrides never
 * come through here — they are set as inline custom properties after mount.
 */
export function paletteStyleSheet(): string {
  return [
    rule(`[${PALETTE_SCOPE_ATTRIBUTE}]`, 'light'),
    rule(`.dark [${PALETTE_SCOPE_ATTRIBUTE}]`, 'dark'),
  ].join('\n\n');
}
