import { describe, expect, test } from 'bun:test';
import {
  defaultKindFor,
  isLinkRole,
  kindsFor,
  LINK_ROLES,
  type LinkRole,
  planLinks,
  ROLE_LABEL,
} from '@/lib/canvas/link-roles';

/**
 * The rule that turns "they are the parent" into rows.
 *
 * Pinned because getting the direction backwards would silently invert somebody's family, and
 * because a sibling is the one choice that expands into more than one row -- or into none at all.
 */

function plan(
  role: LinkRole,
  kind: Parameters<typeof planLinks>[0]['kind'],
  parents: string[],
) {
  return planLinks({
    role,
    kind,
    selfId: 'you',
    otherId: 'other',
    parentsOfSelf: parents,
    selfName: 'You',
  });
}

describe('roles', () => {
  test('every role has a label', () => {
    for (const role of LINK_ROLES) expect(ROLE_LABEL[role].length).toBeGreaterThan(0);
  });

  test('only the declared roles are roles', () => {
    expect(isLinkRole('parent')).toBe(true);
    expect(isLinkRole('sibling')).toBe(true);
    expect(isLinkRole('cousin')).toBe(false);
    expect(isLinkRole(undefined)).toBe(false);
    expect(isLinkRole(null)).toBe(false);
  });

  test('parent and child offer parentage kinds, partner offers partnership kinds', () => {
    for (const role of ['parent', 'child'] as const) {
      expect(kindsFor(role).every((kind) => kind.startsWith('parentage:'))).toBe(true);
    }
    expect(kindsFor('partner').every((kind) => kind.startsWith('partnership:'))).toBe(true);
  });

  /* A sibling is not stored as itself, so there is no kind to qualify and no control to show. */
  test('a sibling offers no kinds at all', () => {
    expect(kindsFor('sibling')).toEqual([]);
  });

  test('each role defaults to the kind it is overwhelmingly likely to be', () => {
    expect(defaultKindFor('parent')).toBe('parentage:biological');
    expect(defaultKindFor('child')).toBe('parentage:biological');
    expect(defaultKindFor('partner')).toBe('partnership:marriage');
  });
});

describe('planLinks', () => {
  /* The inversion that matters: "they are the parent" makes the *other* person the source. */
  test('a parent is stored with the other person as the source', () => {
    expect(plan('parent', 'parentage:biological', [])).toEqual({
      ok: true,
      links: [{ source: 'other', target: 'you', kind: 'parentage:biological' }],
    });
  });

  test('a child is stored with the dragged-from person as the source', () => {
    expect(plan('child', 'parentage:adoptive', [])).toEqual({
      ok: true,
      links: [{ source: 'you', target: 'other', kind: 'parentage:adoptive' }],
    });
  });

  test('a partnership is stored once, undirected', () => {
    expect(plan('partner', 'partnership:marriage', [])).toEqual({
      ok: true,
      links: [{ source: 'you', target: 'other', kind: 'partnership:marriage' }],
    });
  });

  /*
   * A sibling is not a row. It is one parentage row per parent, which is the whole reason this
   * returns a list rather than a single link.
   */
  test('a sibling becomes one parentage row per shared parent', () => {
    const result = plan('sibling', 'parentage:biological', ['mum', 'dad']);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.links).toEqual([
      { source: 'mum', target: 'other', kind: 'parentage:biological' },
      { source: 'dad', target: 'other', kind: 'parentage:biological' },
    ]);
  });

  /* The chosen kind is deliberately ignored: two siblings can reach one parent by different routes. */
  test('a sibling is always biological, whatever kind was selected', () => {
    const result = plan('sibling', 'parentage:step', ['mum']);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.links[0]?.kind).toBe('parentage:biological');
  });

  test('a sibling with nothing to share is refused, with a reason naming the person', () => {
    const result = plan('sibling', 'parentage:biological', []);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toContain('You');
    expect(result.reason).toContain('parent');
  });

  test('a person cannot be related to themselves', () => {
    const result = planLinks({
      role: 'child',
      kind: 'parentage:biological',
      selfId: 'you',
      otherId: 'you',
      parentsOfSelf: [],
      selfName: 'You',
    });
    expect(result.ok).toBe(false);
  });
});
