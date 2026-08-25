import { describe, expect, test } from 'bun:test';
import {
  type Box,
  coupleBar,
  descentPoints,
  JUNCTION,
  midpointOf,
  orthogonalPath,
  type Point,
  partnershipPoints,
} from '@/lib/canvas/junction-path';

/**
 * The geometry, checked as geometry.
 *
 * These assert the properties the drawing depends on rather than path strings: that a bus is shared,
 * that segments stay axis-aligned, that nothing doubles back. A snapshot of an SVG `d` attribute
 * would break on a rounding change and say nothing about whether the figure is right.
 */

const CARD = { width: 176, height: 96 } as const;

function card(x: number, y: number): Box {
  return { x, y, ...CARD };
}

/** Every segment horizontal or vertical. A diagonal here is a line cutting across the canvas. */
function isOrthogonal(points: readonly Point[]): boolean {
  return points.every((point, index) => {
    if (index === 0) return true;
    const previous = points[index - 1];
    if (previous === undefined) return false;
    return Math.abs(point.x - previous.x) < 0.001 || Math.abs(point.y - previous.y) < 0.001;
  });
}

describe('descentPoints', () => {
  const parent = card(0, 0);
  const child = card(300, 216);

  test('leaves the parent at its bottom edge and arrives at the child top edge', () => {
    const points = descentPoints(parent, child, 0);
    expect(points.at(0)).toEqual({ x: 88, y: 96 });
    expect(points.at(-1)).toEqual({ x: 388, y: 216 });
  });

  test('is orthogonal', () => {
    expect(isOrthogonal(descentPoints(parent, child, 0))).toBe(true);
  });

  test('runs its horizontal leg in the gutter, clear of both rows', () => {
    const points = descentPoints(parent, child, 0);
    const busY = points[1]?.y ?? 0;
    expect(busY).toBeGreaterThan(parent.y + parent.height);
    expect(busY).toBeLessThan(child.y);
  });

  /*
   * The point of the whole module: two children of one couple must share a bar. If the bus were keyed
   * to the parent instead, each child would get its own and the figure would read as two unrelated
   * paths rather than one junction.
   */
  test('two children of one parent share a bus', () => {
    const first = descentPoints(parent, card(300, 216), 0);
    const second = descentPoints(parent, card(600, 216), 0);
    expect(first[1]?.y).toBe(second[1]?.y ?? -1);
  });

  test('two parents of one child get separated buses, so both colours stay visible', () => {
    const fromMother = descentPoints(card(0, 0), child, 0);
    const fromFather = descentPoints(card(300, 0), child, 1);
    const gap = Math.abs((fromMother[1]?.y ?? 0) - (fromFather[1]?.y ?? 0));
    expect(gap).toBe(JUNCTION.busGap);
  });

  /*
   * A card dragged level with or above its own parent. A bus placed above the child would then also
   * be above the parent, and the line would leave the parent's bottom edge and double straight back
   * up through the card it came from.
   */
  test('never doubles back when the child is dragged level with its parent', () => {
    const points = descentPoints(card(0, 0), card(300, 40), 0);
    const bottom = 96;
    expect(points.every((point) => point.y >= Math.min(bottom, 40))).toBe(true);
    expect(isOrthogonal(points)).toBe(true);
  });

  test('collapses to a straight drop when parent and child are aligned', () => {
    const points = descentPoints(card(0, 0), card(0, 216), 0);
    expect(new Set(points.map((point) => point.x)).size).toBe(1);
  });
});

describe('coupleBar', () => {
  test('adjacent cards on one row are joined, at their shared vertical centre', () => {
    const bar = coupleBar(card(0, 216), card(232, 216));
    expect(bar).toEqual({ y: 264, fromX: 176, toX: 232 });
  });

  test('is symmetric in its arguments', () => {
    const a = card(0, 216);
    const b = card(232, 216);
    expect(coupleBar(a, b)).toEqual(coupleBar(b, a));
  });

  test('cards too far apart have no bar', () => {
    expect(coupleBar(card(0, 216), card(900, 216))).toBeNull();
  });

  test('cards on different rows have no bar', () => {
    expect(coupleBar(card(0, 0), card(232, 216))).toBeNull();
  });

  /*
   * The property the whole fix rests on: a descent hangs off this bar, so every endpoint it reports
   * has to be on a card's edge. `fromX` is the left card's trailing edge and `toX` the right card's
   * leading edge, so the bar spans exactly the gap and touches both.
   */
  test('the bar touches both cards', () => {
    const left = card(0, 216);
    const right = card(232, 216);
    const bar = coupleBar(left, right);
    expect(bar).not.toBeNull();
    if (bar === null) return;
    expect(bar.fromX).toBe(left.x + left.width);
    expect(bar.toX).toBe(right.x);
    expect(bar.y).toBeGreaterThan(left.y);
    expect(bar.y).toBeLessThan(left.y + left.height);
  });
});

describe('descentPoints from a couple', () => {
  const mother = card(0, 0);
  const father = card(232, 0);
  const child = card(116, 216);

  /*
   * The bug this pins: merging a couple's two descents at their midpoint put the start point in the
   * empty gap between the two cards, so the line began attached to nothing. It now begins on the bar
   * that joins them, which does reach both.
   */
  test('starts exactly on the bar that joins the parents', () => {
    const bar = coupleBar(mother, father);
    const points = descentPoints(mother, child, 0, father);
    expect(bar).not.toBeNull();
    if (bar === null) return;
    expect(points.at(0)).toEqual({ x: 204, y: bar.y });
    expect(points.at(0)?.y).toBe(bar.y);
  });

  test('the start sits between the two cards, on the span the bar covers', () => {
    const bar = coupleBar(mother, father);
    const start = descentPoints(mother, child, 0, father).at(0);
    if (bar === null || start === undefined) throw new Error('expected a bar and a start');
    expect(start.x).toBeGreaterThanOrEqual(bar.fromX);
    expect(start.x).toBeLessThanOrEqual(bar.toX);
  });

  test('both parents of one child produce the same start, so the couple drops once', () => {
    const fromMother = descentPoints(mother, child, 0, father);
    const fromFather = descentPoints(father, child, 0, mother);
    expect(fromMother.at(0)).toEqual(fromFather.at(0));
  });

  test('identical kinds share a bus, so the two paths are one line', () => {
    const fromMother = descentPoints(mother, child, 0, father);
    const fromFather = descentPoints(father, child, 0, mother);
    expect(fromMother).toEqual(fromFather);
  });

  /*
   * No bar to hang from, so falling back to the parent's own bottom edge is what keeps the line
   * attached to something. Two verticals is one more than ideal; a line starting in mid-air is worse.
   */
  test('a couple too far apart falls back to the parent own bottom edge', () => {
    const distant = card(1200, 0);
    const points = descentPoints(mother, child, 0, distant);
    expect(points.at(0)).toEqual({ x: 88, y: 96 });
  });

  test('every descent starts on a card edge or on the couple bar, never in open space', () => {
    const cases: readonly (readonly [Box, Box | undefined])[] = [
      [mother, father],
      [mother, card(1200, 0)],
      [mother, undefined],
      [mother, card(232, 216)],
    ];
    for (const [parent, other] of cases) {
      const start = (
        other === undefined
          ? descentPoints(parent, child, 0)
          : descentPoints(parent, child, 0, other)
      ).at(0);
      if (start === undefined) throw new Error('expected a start point');
      const bar = other === undefined ? null : coupleBar(parent, other);
      if (bar === null) {
        expect(start).toEqual({ x: parent.x + parent.width / 2, y: parent.y + parent.height });
      } else {
        expect(start.y).toBe(bar.y);
        expect(start.x).toBeGreaterThanOrEqual(bar.fromX);
        expect(start.x).toBeLessThanOrEqual(bar.toX);
      }
    }
  });
});

describe('partnershipPoints', () => {
  test('adjacent spouses get a single bar between the facing edges', () => {
    const points = partnershipPoints(card(0, 216), card(232, 216));
    expect(points).toEqual([
      { x: 176, y: 264 },
      { x: 232, y: 264 },
    ]);
  });

  /*
   * A distant couple must not have its line cut through whoever sits between them, which is what a
   * straight bar across the row would do.
   */
  test('a distant couple detours below the row instead of crossing it', () => {
    const points = partnershipPoints(card(0, 216), card(900, 216));
    expect(points.length).toBe(4);
    const rowBottom = 216 + CARD.height;
    for (const point of points) expect(point.y).toBeGreaterThanOrEqual(rowBottom);
    expect(isOrthogonal(points)).toBe(true);
  });

  test('is symmetric in its arguments', () => {
    const a = card(0, 216);
    const b = card(900, 216);
    expect(partnershipPoints(a, b)).toEqual(partnershipPoints(b, a));
  });

  test('partners on different rows are joined between the rows', () => {
    const points = partnershipPoints(card(0, 0), card(300, 216));
    expect(isOrthogonal(points)).toBe(true);
    expect(points.at(0)?.y).toBe(96);
    expect(points.at(-1)?.y).toBe(216);
  });
});

describe('orthogonalPath', () => {
  test('starts with a move and is otherwise finite', () => {
    const path = orthogonalPath(descentPoints(card(0, 0), card(300, 216), 0));
    expect(path.startsWith('M ')).toBe(true);
    expect(path).not.toContain('NaN');
    expect(path).not.toContain('Infinity');
  });

  test('rounds every corner, so a four-point figure has two arcs', () => {
    const path = orthogonalPath(descentPoints(card(0, 0), card(300, 216), 0));
    expect(path.match(/Q/g)?.length).toBe(2);
  });

  /*
   * A short jog between two long runs. An unclamped radius produces an arc wider than the segment it
   * sits on, which visibly overshoots back past the corner.
   */
  test('clamps the radius to the shorter adjoining segment', () => {
    const path = orthogonalPath(
      [
        { x: 0, y: 0 },
        { x: 0, y: 100 },
        { x: 4, y: 100 },
        { x: 4, y: 200 },
      ],
      10,
    );
    const xs = [...path.matchAll(/-?\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
    expect(Math.max(...xs.filter((value) => value <= 4))).toBeLessThanOrEqual(4);
    expect(path).not.toContain('NaN');
  });

  test('a repeated point does not produce a zero-length arc', () => {
    const path = orthogonalPath([
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 100 },
    ]);
    expect(path).toBe('M 0,0 L 0,100');
  });

  test('fewer than two distinct points draws nothing', () => {
    expect(orthogonalPath([{ x: 5, y: 5 }])).toBe('');
    expect(orthogonalPath([])).toBe('');
  });
});

describe('midpointOf', () => {
  test('is halfway along the figure, not halfway between the ends', () => {
    /* An L with a 100 leg and a 300 leg: the midpoint is 200 along, so it is on the long leg. */
    const point = midpointOf([
      { x: 0, y: 0 },
      { x: 0, y: 100 },
      { x: 300, y: 100 },
    ]);
    expect(point).toEqual({ x: 100, y: 100 });
  });

  test('handles a single point and an empty figure', () => {
    expect(midpointOf([{ x: 7, y: 9 }])).toEqual({ x: 7, y: 9 });
    expect(midpointOf([])).toEqual({ x: 0, y: 0 });
  });
});
