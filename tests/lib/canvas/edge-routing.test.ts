import { describe, expect, test } from 'bun:test';
import { collectIncidences, fanBearings, type Incidence } from '@/lib/canvas/edge-fan';
import {
  anchorOf,
  type CubicBezier,
  containsPoint,
  cubicAlongBearings,
  cubicAt,
  distanceBetween,
  exitPoint,
  midpointTangent,
  type NodeBox,
  normaliseAngle,
} from '@/lib/canvas/edge-geometry';
import {
  boxesFromLayout,
  DEFAULT_ROUTING,
  type RoutableEdge,
  routeEdges,
} from '@/lib/canvas/edge-routing';

const CARD = { width: 176, height: 96 } as const;

function box(id: string, x: number, y: number): NodeBox {
  return { id, x, y, width: CARD.width, height: CARD.height };
}

/** A three-generation column: every edge in it wants the same vertical bearing. */
function column(): ReadonlyMap<string, NodeBox> {
  return new Map([
    ['grandparent', box('grandparent', 0, 0)],
    ['parent', box('parent', 0, 184)],
    ['child', box('child', 0, 368)],
  ]);
}

const COLUMN_EDGES: readonly RoutableEdge[] = [
  { id: 'gp-p', source: 'grandparent', target: 'parent' },
  { id: 'gp-c', source: 'grandparent', target: 'child' },
  { id: 'p-c', source: 'parent', target: 'child' },
];

/** A hub with five edges radiating from one anchor, the case the brief calls out. */
function hub(): { boxes: ReadonlyMap<string, NodeBox>; edges: readonly RoutableEdge[] } {
  const boxes = new Map([
    ['ego', box('ego', 220, 184)],
    ['mother', box('mother', 0, 0)],
    ['father', box('father', 440, 0)],
    ['partner', box('partner', 440, 184)],
    ['son', box('son', 110, 368)],
    ['daughter', box('daughter', 330, 368)],
  ]);
  const edges: readonly RoutableEdge[] = [
    { id: 'e-mother', source: 'mother', target: 'ego' },
    { id: 'e-father', source: 'father', target: 'ego' },
    { id: 'e-partner', source: 'ego', target: 'partner' },
    { id: 'e-son', source: 'ego', target: 'son' },
    { id: 'e-daughter', source: 'ego', target: 'daughter' },
  ];
  return { boxes, edges };
}

function samples(curve: CubicBezier, count = 64) {
  return Array.from({ length: count + 1 }, (_, i) => cubicAt(curve, i / count));
}

function curveOf(path: string): CubicBezier {
  const numbers = path.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  expect(numbers).toHaveLength(8);
  const [x0, y0, x1, y1, x2, y2, x3, y3] = numbers;
  expect(y3).toBeDefined();
  return {
    start: { x: x0 ?? 0, y: y0 ?? 0 },
    startControl: { x: x1 ?? 0, y: y1 ?? 0 },
    endControl: { x: x2 ?? 0, y: y2 ?? 0 },
    end: { x: x3 ?? 0, y: y3 ?? 0 },
  };
}

describe('exitPoint keeps a stroke off the card it leaves', () => {
  test('lands on the inflated boundary, never inside the card', () => {
    const subject = box('n', 100, 50);
    for (let degrees = 0; degrees < 360; degrees += 3) {
      const point = exitPoint(subject, (degrees * Math.PI) / 180, DEFAULT_ROUTING.clearance);
      expect(containsPoint(subject, point)).toBe(false);
    }
  });

  test('clearance is honoured on every side', () => {
    const subject = box('n', 0, 0);
    const clearance = DEFAULT_ROUTING.clearance;
    const right = exitPoint(subject, 0, clearance);
    const down = exitPoint(subject, Math.PI / 2, clearance);
    const left = exitPoint(subject, Math.PI, clearance);
    const up = exitPoint(subject, -Math.PI / 2, clearance);
    expect(right.x).toBeCloseTo(CARD.width + clearance, 6);
    expect(left.x).toBeCloseTo(-clearance, 6);
    expect(down.y).toBeCloseTo(CARD.height + clearance, 6);
    expect(up.y).toBeCloseTo(-clearance, 6);
  });

  test('the anchor is the card centre, so every edge shares one origin', () => {
    expect(anchorOf(box('n', 100, 200))).toEqual({ x: 188, y: 248 });
  });
});

describe('fanning separates edges that would otherwise stack', () => {
  test('identical bearings are spread by at least fanStep', () => {
    const stacked: readonly Incidence[] = [
      { edgeId: 'a', otherId: 'x', natural: Math.PI / 2 },
      { edgeId: 'b', otherId: 'y', natural: Math.PI / 2 },
      { edgeId: 'c', otherId: 'z', natural: Math.PI / 2 },
    ];
    const assigned = [...fanBearings(stacked, DEFAULT_ROUTING).values()].sort((a, b) => a - b);
    expect(assigned).toHaveLength(3);
    for (let i = 1; i < assigned.length; i += 1) {
      const previous = assigned[i - 1] ?? 0;
      const current = assigned[i] ?? 0;
      expect(current - previous).toBeGreaterThanOrEqual(DEFAULT_ROUTING.fanStep - 1e-9);
    }
  });

  test('a lone edge keeps the bearing that points straight at its target', () => {
    const single: readonly Incidence[] = [{ edgeId: 'a', otherId: 'x', natural: 1.234 }];
    expect(fanBearings(single, DEFAULT_ROUTING).get('a')).toBeCloseTo(1.234, 12);
  });

  test('well-separated edges are left exactly where they were', () => {
    const spread: readonly Incidence[] = [
      { edgeId: 'a', otherId: 'x', natural: 0.2 },
      { edgeId: 'b', otherId: 'y', natural: 1.8 },
      { edgeId: 'c', otherId: 'z', natural: 3.6 },
    ];
    const assigned = fanBearings(spread, DEFAULT_ROUTING);
    expect(assigned.get('a')).toBeCloseTo(0.2, 12);
    expect(assigned.get('b')).toBeCloseTo(1.8, 12);
    expect(assigned.get('c')).toBeCloseTo(3.6, 12);
  });

  test('a run straddling zero is still recognised as a collision', () => {
    // Two partners both placed inline-end: bearings 0.02 and 6.26 are 0.04 rad apart, not 6.24.
    const straddling: readonly Incidence[] = [
      { edgeId: 'a', otherId: 'x', natural: 0.02 },
      { edgeId: 'b', otherId: 'y', natural: 6.26 },
    ];
    const assigned = fanBearings(straddling, DEFAULT_ROUTING);
    const a = assigned.get('a') ?? 0;
    const b = assigned.get('b') ?? 0;
    const separation = Math.abs(((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    expect(separation).toBeGreaterThanOrEqual(DEFAULT_ROUTING.fanStep - 1e-9);
  });

  test('a large cluster compresses rather than fanning past maxClusterSpread', () => {
    const many: readonly Incidence[] = Array.from({ length: 14 }, (_, i) => ({
      edgeId: `e${i}`,
      otherId: `o${i}`,
      natural: Math.PI / 2,
    }));
    const assigned = [...fanBearings(many, DEFAULT_ROUTING).values()];
    const spread = Math.max(...assigned) - Math.min(...assigned);
    expect(spread).toBeLessThanOrEqual(DEFAULT_ROUTING.maxClusterSpread + 1e-9);
  });

  test('the minimum separation holds across every pair, not just within a collided run', () => {
    /*
     * The property a per-cluster fan does not have. Spreading collided groups about their own
     * centres can push a group member to within less than `fanStep` of an edge that was never in
     * that group — measured at 17.1° under a 20° step on a real five-edge anchor, before the
     * monotone push replaced it. Swept over many deterministic arrangements rather than one
     * fixture, because the failure only shows at particular spacings.
     */
    for (let degree = 2; degree <= 12; degree += 1) {
      const step = Math.min(
        DEFAULT_ROUTING.fanStep,
        DEFAULT_ROUTING.maxClusterSpread / (degree - 1),
      );
      for (let spacing = 1; spacing <= 40; spacing += 1) {
        const incidences: readonly Incidence[] = Array.from({ length: degree }, (_, i) => ({
          edgeId: `e${i}`,
          otherId: `o${i}`,
          natural: normaliseAngle(0.37 * spacing + i * spacing * 0.041),
        }));
        const assigned = [...fanBearings(incidences, DEFAULT_ROUTING).values()];
        expect(assigned).toHaveLength(degree);
        for (let i = 0; i < assigned.length; i += 1) {
          for (let j = i + 1; j < assigned.length; j += 1) {
            const gap = Math.abs(
              (((assigned[i] ?? 0) - (assigned[j] ?? 0) + Math.PI * 3) % (Math.PI * 2)) -
                Math.PI,
            );
            expect(
              gap,
              `degree ${degree}, spacing ${spacing}: pair ${i}/${j} only ${((gap * 180) / Math.PI).toFixed(1)}deg apart`,
            ).toBeGreaterThanOrEqual(step - 1e-9);
          }
        }
      }
    }
  });

  test('no edge is turned more than 90 degrees from where it actually points', () => {
    /*
     * The guarantee that stops a fanned stroke needing to wrap back around its own card. If this
     * ever exceeds a right angle, `edge-routing`'s claim that a curve never re-enters the card it
     * left is no longer sound.
     */
    for (let degree = 2; degree <= 12; degree += 1) {
      for (let spread = 0; spread <= 12; spread += 1) {
        const incidences: readonly Incidence[] = Array.from({ length: degree }, (_, i) => ({
          edgeId: `e${i}`,
          otherId: `o${i}`,
          natural: normaliseAngle(1.1 + i * spread * 0.03),
        }));
        const assigned = fanBearings(incidences, DEFAULT_ROUTING);
        for (const incidence of incidences) {
          const delta = Math.abs(
            (((assigned.get(incidence.edgeId) ?? 0) - incidence.natural + Math.PI * 3) %
              (Math.PI * 2)) -
              Math.PI,
          );
          expect(
            delta,
            `degree ${degree}, spread ${spread}: ${incidence.edgeId} turned ${((delta * 180) / Math.PI).toFixed(1)}deg`,
          ).toBeLessThan(Math.PI / 2);
        }
      }
    }
  });
});

describe('routeEdges over a real single-anchor graph', () => {
  test('a hub of five edges gives every edge its own departure bearing', () => {
    const { boxes, edges } = hub();
    const routed = routeEdges(boxes, edges);
    expect(routed.size).toBe(5);

    const atEgo = edges.map((edge) => {
      const entry = routed.get(edge.id);
      expect(entry).toBeDefined();
      if (entry === undefined) return 0;
      return edge.source === 'ego' ? entry.sourceBearing : entry.targetBearing;
    });

    for (let i = 0; i < atEgo.length; i += 1) {
      for (let j = i + 1; j < atEgo.length; j += 1) {
        const separation = Math.abs(
          (((atEgo[i] ?? 0) - (atEgo[j] ?? 0) + Math.PI * 3) % (Math.PI * 2)) - Math.PI,
        );
        expect(separation, `edges ${i} and ${j} at ego`).toBeGreaterThan(0.05);
      }
    }
  });

  test('every exit point at a hub is a distinct coordinate', () => {
    const { boxes, edges } = hub();
    const routed = routeEdges(boxes, edges);
    const points = edges.map((edge) => {
      const entry = routed.get(edge.id);
      const point = edge.source === 'ego' ? entry?.sourcePoint : entry?.targetPoint;
      return `${point?.x.toFixed(2)},${point?.y.toFixed(2)}`;
    });
    expect(new Set(points).size).toBe(points.length);
  });

  test('no curve crosses the card it left or the card it arrives at', () => {
    /*
     * The requirement the single anchor creates. A centre anchor is radial, so without
     * trimming at the boundary every edge would be drawn straight over its own card; this is
     * the assertion that the trim plus the bounded fan deviation actually achieve it.
     */
    for (const fixture of [hub(), { boxes: column(), edges: COLUMN_EDGES }]) {
      const routed = routeEdges(fixture.boxes, fixture.edges);
      for (const edge of fixture.edges) {
        const entry = routed.get(edge.id);
        if (entry === undefined) continue;
        const own = [fixture.boxes.get(edge.source), fixture.boxes.get(edge.target)];
        for (const point of samples(curveOf(entry.path))) {
          for (const card of own) {
            if (card === undefined) continue;
            expect(containsPoint(card, point), `${edge.id} crosses ${card.id}`).toBe(false);
          }
        }
      }
    }
  });

  test('between immediate relatives no curve crosses any card at all', () => {
    // The ordinary case: one generation step, or a partner alongside. Locked in as a regression
    // guard, because this is what the canvas actually draws almost all of the time.
    const { boxes, edges } = hub();
    const routed = routeEdges(boxes, edges);
    for (const [id, edge] of routed) {
      for (const point of samples(curveOf(edge.path))) {
        for (const card of boxes.values()) {
          expect(containsPoint(card, point), `${id} crosses ${card.id}`).toBe(false);
        }
      }
    }
  });

  test('a skip-generation edge may cross an intervening card — a known limit', () => {
    /*
     * Recorded rather than hidden. `gp-c` links a grandparent straight to a grandchild while
     * the parent sits between them in the same centred column, so the stroke passes over the
     * parent's card. Clearing it would need obstacle-avoiding pathfinding — the A* grid this
     * router deliberately does not have — and the layout, not the router, is what puts a card
     * in the way. If this ever stops being true the router got smarter and the changelog's
     * stated limitation is stale.
     */
    const boxes = column();
    const routed = routeEdges(boxes, COLUMN_EDGES);
    const parent = boxes.get('parent');
    const skip = routed.get('gp-c');
    expect(parent).toBeDefined();
    expect(skip).toBeDefined();
    if (parent === undefined || skip === undefined) return;
    const crosses = samples(curveOf(skip.path)).some((point) => containsPoint(parent, point));
    expect(crosses).toBe(true);
  });

  test('a three-generation column fans its stacked vertical edges apart', () => {
    const routed = routeEdges(column(), COLUMN_EDGES);
    // At the grandparent both edges point straight down; they must not share a bearing.
    const a = routed.get('gp-p')?.sourceBearing ?? 0;
    const b = routed.get('gp-c')?.sourceBearing ?? 0;
    expect(Math.abs(a - b)).toBeGreaterThanOrEqual(DEFAULT_ROUTING.fanStep - 1e-9);
  });

  test('edges pointing outside the loaded neighbourhood are omitted, not guessed', () => {
    const routed = routeEdges(column(), [
      { id: 'inside', source: 'parent', target: 'child' },
      { id: 'dangling', source: 'parent', target: 'not-loaded' },
      { id: 'self', source: 'parent', target: 'parent' },
    ]);
    expect([...routed.keys()]).toEqual(['inside']);
  });
});

describe('output is deterministic', () => {
  test('the same graph routes to byte-identical paths every time', () => {
    const { boxes, edges } = hub();
    const first = routeEdges(boxes, edges);
    for (let i = 0; i < 5; i += 1) {
      const again = routeEdges(boxes, edges);
      for (const [id, edge] of first) {
        expect(again.get(id)?.path).toBe(edge.path);
      }
    }
  });

  test('input order does not change any path', () => {
    const { boxes, edges } = hub();
    const forwards = routeEdges(boxes, edges);
    const backwards = routeEdges(boxes, [...edges].reverse());
    expect(backwards.size).toBe(forwards.size);
    for (const [id, edge] of forwards) {
      expect(backwards.get(id)?.path, `path for ${id}`).toBe(edge.path);
    }
  });

  test('coordinates are rounded, so no path carries a float tail', () => {
    const { boxes, edges } = hub();
    for (const edge of routeEdges(boxes, edges).values()) {
      for (const number of edge.path.match(/-?\d+(?:\.\d+)?/g) ?? []) {
        const decimals = number.split('.')[1] ?? '';
        expect(decimals.length, `"${number}" in ${edge.path}`).toBeLessThanOrEqual(2);
      }
      expect(edge.path).not.toContain('NaN');
      expect(edge.path).not.toContain('-0 ');
    }
  });
});

describe('curve helpers', () => {
  test('the cubic leaves and arrives along the bearings it was given', () => {
    const curve = cubicAlongBearings(
      { x: 0, y: 0 },
      0,
      { x: 300, y: 0 },
      Math.PI,
      DEFAULT_ROUTING.curvature,
      DEFAULT_ROUTING.minControl,
      DEFAULT_ROUTING.maxControl,
    );
    expect(curve.startControl.y).toBeCloseTo(0, 9);
    expect(curve.startControl.x).toBeGreaterThan(0);
    expect(curve.endControl.x).toBeLessThan(300);
    expect(distanceBetween(curve.start, curve.startControl)).toBeCloseTo(
      distanceBetween(curve.end, curve.endControl),
      9,
    );
  });

  test('the midpoint tangent is the direction the stroke is travelling', () => {
    const curve = cubicAlongBearings(
      { x: 0, y: 0 },
      0,
      { x: 200, y: 0 },
      Math.PI,
      0.3,
      10,
      100,
    );
    expect(midpointTangent(curve)).toBeCloseTo(0, 9);
    expect(cubicAt(curve, 0.5).x).toBeCloseTo(100, 6);
  });

  test('boxesFromLayout treats layout positions as top-start corners', () => {
    const boxes = boxesFromLayout(new Map([['a', { x: 10, y: 20 }]]), 176, 96);
    expect(boxes.get('a')).toEqual({ id: 'a', x: 10, y: 20, width: 176, height: 96 });
    expect(anchorOf({ id: 'a', x: 10, y: 20, width: 176, height: 96 })).toEqual({
      x: 98,
      y: 68,
    });
  });

  test('collectIncidences records a bearing for both ends of every edge', () => {
    const incidences = collectIncidences(column(), [
      { id: 'p-c', source: 'parent', target: 'child' },
    ]);
    expect(incidences.get('parent')).toHaveLength(1);
    expect(incidences.get('child')).toHaveLength(1);
    // Parent sees the child below (+y is down); the child sees the parent above.
    expect(incidences.get('parent')?.[0]?.natural).toBeCloseTo(Math.PI / 2, 6);
    expect(incidences.get('child')?.[0]?.natural).toBeCloseTo((Math.PI * 3) / 2, 6);
  });
});
