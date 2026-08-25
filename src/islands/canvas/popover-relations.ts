import type { PopoverRelation } from '@/components/canvas/PersonPopover';
import type { CanvasSeed } from '@/components/canvas/types';
import { familyOf, relationLabelFrom } from '@/lib/canvas/relation-kinds';

/**
 * One person's relationships, phrased from their side.
 *
 * A stored parentage row is one edge and two statements: Meera is Rohan's step parent, and Rohan
 * is Meera's step child. A list of someone's relationships has to say whichever is true from where
 * the reader is standing, or half the rows read backwards.
 *
 * Pure, and out of the island so the island stays a mount-and-wire shell.
 */
export function popoverRelations(
  seed: CanvasSeed,
  personId: string,
): readonly PopoverRelation[] {
  const nameOf = (id: string) => seed.people.find((person) => person.id === id)?.name ?? id;

  return seed.relations.flatMap((relation) => {
    const isSource = relation.source === personId;
    const isTarget = relation.target === personId;
    if (!isSource && !isTarget) return [];

    const other = nameOf(isSource ? relation.target : relation.source);
    const label = relationLabelFrom(relation.kind, isSource ? 'source' : 'target');
    // "Parent *of* Rohan" but "Marriage partner *with* Arun": descent has a direction, a union
    // does not, and "partner of" reads like ownership.
    const joiner = familyOf(relation.kind) === 'parentage' ? 'of' : 'with';

    return [
      {
        id: relation.id,
        kind: relation.kind,
        description: `${label} ${joiner} ${other}`,
        // Sorted, so the key is the same whichever end of the edge is being looked at.
        pairKey: [relation.source, relation.target].sort().join('~'),
      },
    ];
  });
}
