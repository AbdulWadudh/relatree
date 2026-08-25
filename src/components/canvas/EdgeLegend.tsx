import { cssVariableName, edgeSignature } from '@/lib/canvas/edge-palette';
import {
  PARENTAGE_KINDS,
  RELATIONSHIP_KINDS,
  type RelationKind,
  relationLabel,
} from '@/lib/canvas/relation-kinds';

/**
 * What each stroke means. An SSR component: it displays, so it ships no JavaScript.
 *
 * Each row is an SVG swatch drawn with the same colour variable, width and dash as the edge it
 * describes, rather than a filled square. A square would show only the colour, and colour is the
 * one channel that does not survive dichromacy here — the dash pattern is what a reader actually
 * matches against the canvas, so the legend has to show it.
 *
 * Only the kinds present on the canvas are listed. A legend enumerating twelve relationships
 * when the tree contains two is noise, and on a 375px viewport it is most of the screen.
 */

interface EdgeLegendProps {
  readonly kinds: readonly RelationKind[];
  readonly className?: string;
}

const SWATCH_WIDTH = 28;
const SWATCH_HEIGHT = 12;

function LegendSwatch({ kind }: { readonly kind: RelationKind }) {
  const { dash, width } = edgeSignature(kind);
  return (
    <svg
      width={SWATCH_WIDTH}
      height={SWATCH_HEIGHT}
      viewBox={`0 0 ${SWATCH_WIDTH} ${SWATCH_HEIGHT}`}
      className="shrink-0"
      aria-hidden={true}
      focusable={false}
    >
      <line
        x1={1}
        y1={SWATCH_HEIGHT / 2}
        x2={SWATCH_WIDTH - 1}
        y2={SWATCH_HEIGHT / 2}
        stroke={`var(${cssVariableName(kind)})`}
        strokeWidth={width}
        strokeDasharray={dash}
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Schema order, so the legend never reshuffles as the visible set changes. */
const CANONICAL_ORDER: readonly RelationKind[] = [
  ...PARENTAGE_KINDS.map((kind): RelationKind => `parentage:${kind}`),
  ...RELATIONSHIP_KINDS.map((kind): RelationKind => `partnership:${kind}`),
];

export function EdgeLegend({ kinds, className }: EdgeLegendProps) {
  const present = CANONICAL_ORDER.filter((kind) => kinds.includes(kind));
  if (present.length === 0) return null;

  return (
    <section aria-labelledby="edge-legend-heading" className={className}>
      <h2 id="edge-legend-heading" className="font-medium text-muted-foreground text-xs">
        What the lines mean
      </h2>
      {/*
        Tight on purpose. This bar is persistent chrome on a phone viewport, so every row it
        wraps to is a row taken off the canvas. The gaps carry that, not the type size: 11px
        labels saved barely a line and cost legibility, so the text stays at 12px.
      */}
      <dl className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
        {present.map((kind) => (
          // `dt`/`dd` pairs, so a screen reader reads the swatch's meaning as a definition
          // rather than as two unrelated list items.
          <div key={kind} className="flex items-center gap-1.5">
            <dt className="flex items-center">
              <LegendSwatch kind={kind} />
            </dt>
            <dd className="text-xs leading-none">{relationLabel(kind)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
