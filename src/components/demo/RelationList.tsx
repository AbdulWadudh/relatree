import { isLiving, type Person } from '@/components/landing/utils/family-data';
import type { Adjacency } from '@/components/landing/utils/family-graph';
import { kinship } from '@/components/landing/utils/kinship';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface RelationListProps {
  readonly people: readonly Person[];
  readonly adjacency: Adjacency;
  readonly focusId: string;
  readonly onFocusChange: (id: string) => void;
  /** Ids added during this session, so they can be marked as new. */
  readonly addedIds: ReadonlySet<string>;
}

/**
 * Everyone in the tree, named from wherever it is currently being read.
 *
 * Every row re-reads when the focus moves — that is the whole demonstration, and it is why the
 * relation is the one value on the row that gets a badge. The rest is fixed fact.
 *
 * "Read from here" is an explicit control rather than a click on the row: silently relabelling
 * every row on a stray tap is disorienting, and it has to be keyboard-reachable anyway.
 */
export function RelationList({
  people,
  adjacency,
  focusId,
  onFocusChange,
  addedIds,
}: RelationListProps) {
  const sorted = [...people].sort((a, b) => a.born - b.born);

  return (
    <ul className="divide-y divide-border border-border border-y">
      {sorted.map((person) => {
        const relation = kinship(focusId, person.id, adjacency);
        const isFocus = person.id === focusId;
        return (
          <li key={person.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
            <span className="shrink-0 font-heading font-semibold text-base">{person.name}</span>

            <Badge
              variant={isFocus ? 'secondary' : 'default'}
              className="shrink-0 bg-primary/15 text-primary"
            >
              {isFocus ? 'You are here' : relation.label}
            </Badge>

            {addedIds.has(person.id) ? (
              <Badge variant="outline" className="shrink-0 text-xs">
                Added by you
              </Badge>
            ) : null}

            <span className="ms-auto flex items-center gap-3">
              <span className="truncate text-end text-muted-foreground text-xs tabular-nums sm:text-sm">
                {isLiving(person)
                  ? `Born ${person.born} in ${person.place}`
                  : `Born ${person.born} · Died ${person.died}`}
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={isFocus}
                onClick={() => onFocusChange(person.id)}
                className="min-h-11 shrink-0"
              >
                Read From Here
              </Button>
            </span>

            {relation.gloss === '' || isFocus ? null : (
              <span className="w-full text-muted-foreground text-xs">{relation.gloss}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
