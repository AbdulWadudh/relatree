import { describe, expect, test } from 'bun:test';
import type { CanvasSeed } from '@/components/canvas/types';
import {
  addPerson,
  addRelation,
  derivePersonId,
  graphOf,
  reconnectRelation,
  removePerson,
  removeRelation,
  updatePerson,
  wouldCreateCycle,
} from '@/lib/canvas/graph-edit';

function person(id: string, born: number) {
  return { id, name: id, sex: 'unspecified' as const, born, place: 'Nowhere' };
}

/** grandparent → parent → child, plus a partnership, which is enough to exercise every rule. */
function seed(): CanvasSeed {
  return {
    treeId: 't',
    treeName: 'Test',
    focusId: 'child',
    referenceYear: 2026,
    isSample: true,
    people: [
      person('grandparent', 1940),
      person('parent', 1965),
      person('child', 1990),
      person('outsider', 1988),
    ],
    relations: [
      {
        id: 'p:grandparent:parent',
        source: 'grandparent',
        target: 'parent',
        kind: 'parentage:biological',
      },
      { id: 'p:parent:child', source: 'parent', target: 'child', kind: 'parentage:biological' },
      {
        id: 's:parent:outsider',
        source: 'parent',
        target: 'outsider',
        kind: 'partnership:marriage',
        status: 'active',
      },
    ],
  };
}

describe('adding a relationship', () => {
  test('accepts a new parentage edge', () => {
    const result = addRelation(seed(), {
      source: 'outsider',
      target: 'child',
      kind: 'parentage:step',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.seed.relations).toHaveLength(4);
    expect(graphOf(result.seed).parentEdges).toHaveLength(3);
  });

  test('rejects a person relating to themselves', () => {
    const result = addRelation(seed(), {
      source: 'child',
      target: 'child',
      kind: 'parentage:biological',
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rejection.reason).toBe('self-relation');
  });

  test('rejects an endpoint that is not on the canvas', () => {
    const result = addRelation(seed(), {
      source: 'ghost',
      target: 'child',
      kind: 'parentage:biological',
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rejection.reason).toBe('unknown-person');
  });

  test('rejects an edge that already exists', () => {
    const result = addRelation(seed(), {
      source: 'parent',
      target: 'child',
      kind: 'parentage:biological',
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rejection.reason).toBe('duplicate');
  });

  test('a partnership duplicate is caught in either direction, because a union has no order', () => {
    const reversed = addRelation(seed(), {
      source: 'outsider',
      target: 'parent',
      kind: 'partnership:marriage',
    });
    expect(reversed.ok).toBe(false);
    if (reversed.ok) return;
    expect(reversed.rejection.reason).toBe('duplicate');
  });

  test('the same pair may hold two relationships of different kinds', () => {
    const result = addRelation(seed(), {
      source: 'parent',
      target: 'child',
      kind: 'parentage:adoptive',
    });
    // A child can be both biologically and adoptively linked to one parent — a stepparent who
    // later adopts. Rejecting that would lose real genealogy.
    expect(result.ok).toBe(true);
  });
});

describe('acyclicity', () => {
  test('refuses to make a descendant into an ancestor', () => {
    const result = addRelation(seed(), {
      source: 'child',
      target: 'grandparent',
      kind: 'parentage:biological',
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rejection.reason).toBe('cycle');
    expect(result.rejection.message).toContain('own ancestor');
  });

  test('refuses a one-step loop back onto a direct parent', () => {
    expect(wouldCreateCycle(seed().relations, 'child', 'parent')).toBe(true);
  });

  test('allows a link that only looks like it doubles back', () => {
    // `outsider` is a partner, not an ancestor, so parenting the grandparent is merely odd data.
    expect(wouldCreateCycle(seed().relations, 'outsider', 'grandparent')).toBe(false);
  });

  test('terminates on an already-cyclic graph rather than hanging', () => {
    const cyclic = seed();
    const looped: CanvasSeed = {
      ...cyclic,
      relations: [
        ...cyclic.relations,
        { id: 'loop', source: 'child', target: 'grandparent', kind: 'parentage:unknown' },
      ],
    };
    expect(wouldCreateCycle(looped.relations, 'grandparent', 'parent')).toBe(true);
  });

  test('a partnership is never a cycle, however it is drawn', () => {
    const result = addRelation(seed(), {
      source: 'child',
      target: 'grandparent',
      kind: 'partnership:partnership',
    });
    expect(result.ok).toBe(true);
  });
});

describe('reconnecting', () => {
  test("moves an edge's end to a different person", () => {
    const result = reconnectRelation(seed(), 'p:parent:child', 'source', 'outsider');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const parents = graphOf(result.seed).parentEdges.filter((edge) => edge.child === 'child');
    expect(parents).toHaveLength(1);
    expect(parents[0]?.parent).toBe('outsider');
  });

  test('the moved edge is not treated as a duplicate of itself', () => {
    // Reconnecting to the same person is a no-op the user can perform by dropping where they
    // started. It must succeed, not report "already recorded".
    const result = reconnectRelation(seed(), 'p:parent:child', 'source', 'parent');
    expect(result.ok).toBe(true);
  });

  test('still refuses a reconnect that would close a loop', () => {
    const result = reconnectRelation(seed(), 'p:grandparent:parent', 'source', 'child');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rejection.reason).toBe('cycle');
  });

  test('rejects a relation that no longer exists', () => {
    const result = reconnectRelation(seed(), 'p:nope:nope', 'source', 'child');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rejection.reason).toBe('unknown-relation');
  });
});

describe('removing', () => {
  test('drops one relationship and leaves the rest', () => {
    const result = removeRelation(seed(), 'p:parent:child');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.seed.relations).toHaveLength(2);
    expect(result.seed.people).toHaveLength(4);
  });

  test('removing a person takes their relationships with them', () => {
    const result = removePerson(seed(), 'parent');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.seed.people.map((p) => p.id)).toEqual(['grandparent', 'child', 'outsider']);
    // All three original relations touched `parent`, so none may survive as a dangling edge.
    expect(result.seed.relations).toHaveLength(0);
  });

  test('rejects removing someone who is not there', () => {
    const result = removePerson(seed(), 'ghost');
    expect(result.ok).toBe(false);
  });
});

describe('adding and editing a person', () => {
  test('adds someone with no relationships', () => {
    const result = addPerson(seed(), person('newcomer', 2001));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.seed.people).toHaveLength(5);
    expect(result.seed.relations).toHaveLength(3);
  });

  test('rejects a duplicate id', () => {
    const result = addPerson(seed(), person('child', 1990));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rejection.reason).toBe('duplicate');
  });

  test('patches a person without touching the others', () => {
    const result = updatePerson(seed(), 'child', { name: 'Renamed', born: 1991 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const updated = result.seed.people.find((p) => p.id === 'child');
    expect(updated?.name).toBe('Renamed');
    expect(updated?.born).toBe(1991);
    expect(result.seed.people.find((p) => p.id === 'parent')?.name).toBe('parent');
  });
});

describe('derived ids', () => {
  test('slugifies a name', () => {
    expect(derivePersonId('Anjali Sharma', new Set())).toBe('anjali-sharma');
  });

  test('de-duplicates, because two Anjalis in one family is ordinary', () => {
    const taken = new Set(['anjali', 'anjali-2']);
    expect(derivePersonId('Anjali', taken)).toBe('anjali-3');
  });

  test('falls back for a name with nothing sluggable in it', () => {
    expect(derivePersonId('...', new Set())).toBe('person');
    expect(derivePersonId('...', new Set(['person']))).toBe('person-2');
  });
});

describe('edits never mutate the seed they were given', () => {
  test('the original is untouched by every operation', () => {
    const original = seed();
    const snapshot = JSON.stringify(original);
    addRelation(original, { source: 'outsider', target: 'child', kind: 'parentage:step' });
    removeRelation(original, 'p:parent:child');
    reconnectRelation(original, 'p:parent:child', 'source', 'outsider');
    addPerson(original, person('newcomer', 2001));
    removePerson(original, 'parent');
    updatePerson(original, 'child', { name: 'Renamed' });
    expect(JSON.stringify(original)).toBe(snapshot);
  });
});
