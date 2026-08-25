import { useMemo, useState } from 'react';
import { AddPersonForm, type NewPerson } from '@/components/demo/AddPersonForm';
import { RelationList } from '@/components/demo/RelationList';
import { DEMO_FAMILY } from '@/components/landing/utils/demo-family';
import { Button } from '@/components/ui/button';
import { FamilyCanvas } from '@/islands/demo/FamilyCanvas';
import {
  buildAdjacency,
  type FamilyGraph,
  type ParentEdge,
  type Person,
} from '@/lib/relations';

/**
 * The sandbox. The landing page's family, opened up so it can be extended.
 *
 * **Nothing here is saved.** There is no session and no database write: the whole graph lives
 * in this component's state and is gone on reload. That is deliberate rather than unfinished —
 * every write in this product goes through `lib/db/mutations` with `current_user_id` set and
 * the guards applied, and a sandbox that quietly bypassed that would be the wrong thing to
 * build. The page says so plainly rather than letting anyone find out by refreshing.
 *
 * It is the only place the kinship engine runs over a graph that changes, which is why the
 * engine takes its adjacency as an argument instead of deriving one fixed one at module load.
 */
export default function DemoTree() {
  /*
   * Read once, on mount, and held. The sandbox has no server-supplied year to thread through, and
   * a clock read during render would differ between the SSR pass and hydration.
   */
  const [referenceYear] = useState(() => new Date().getUTCFullYear());
  const [graph, setGraph] = useState<FamilyGraph>(DEMO_FAMILY);
  const [focusId, setFocusId] = useState('you');
  const [addedIds, setAddedIds] = useState<ReadonlySet<string>>(new Set());

  // Rebuilt only when the graph actually changes; every label on the page reads from it.
  const adjacency = useMemo(() => buildAdjacency(graph), [graph]);

  const addPerson = (input: NewPerson) => {
    /*
     * Ids are derived from the name and de-duplicated with a counter. Two people called Anjali
     * is an ordinary thing in a family, and the second one must not overwrite the first.
     */
    const base = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const stem = base.length > 0 ? base : 'person';
    let id = stem;
    let suffix = 2;
    while (graph.people.some((person) => person.id === id)) {
      id = `${stem}-${suffix}`;
      suffix += 1;
    }

    const person: Person = {
      id,
      name: input.name,
      sex: input.sex,
      born: input.born,
      place: 'Added here',
    };

    const parentEdges: ParentEdge[] = [...graph.parentEdges];
    const spouseEdges: (readonly [string, string])[] = [...graph.spouseEdges];

    if (input.attachment === 'child-of')
      parentEdges.push({ parent: input.relativeId, child: id });
    if (input.attachment === 'parent-of')
      parentEdges.push({ parent: id, child: input.relativeId });
    if (input.attachment === 'partner-of') spouseEdges.push([input.relativeId, id] as const);

    setGraph({ people: [...graph.people, person], parentEdges, spouseEdges });
    setAddedIds(new Set([...addedIds, id]));
  };

  const reset = () => {
    setGraph(DEMO_FAMILY);
    setFocusId('you');
    setAddedIds(new Set());
  };

  const reader = adjacency.byId.get(focusId);
  const readerName = focusId === 'you' ? 'you' : (reader?.name ?? focusId);

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="demo-people">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="demo-people" className="font-heading font-semibold text-xl tracking-tight">
            Reading from {readerName}
          </h2>
          <p className="text-muted-foreground text-sm">
            {graph.people.length} people · every label below is computed, not stored
          </p>
        </div>

        {/*
          The canvas is the product; the list is the same graph in a form that a screen reader
          and a narrow phone can both handle. React Flow's canvas is not readable by either, so
          the list is not a fallback — it is the accessible half of the same view.
        */}
        <div className="mt-5">
          <FamilyCanvas
            graph={graph}
            referenceYear={referenceYear}
            focusId={focusId}
            onFocusChange={setFocusId}
            addedIds={addedIds}
          />
        </div>

        <details className="mt-4 rounded-lg border border-border">
          <summary className="cursor-pointer px-4 py-3 font-medium text-sm">
            Read it as a list
          </summary>
          <div className="px-4 pb-4">
            <RelationList
              people={graph.people}
              adjacency={adjacency}
              focusId={focusId}
              onFocusChange={setFocusId}
              addedIds={addedIds}
            />
          </div>
        </details>
      </section>

      <section
        aria-labelledby="demo-add"
        className="rounded-lg border border-border p-5 sm:p-6"
      >
        <h2 id="demo-add" className="font-heading font-semibold text-xl tracking-tight">
          Add someone
        </h2>
        <p className="mt-2 text-pretty text-muted-foreground text-sm leading-relaxed">
          Give them one connection. Everything else — their siblings, their cousins, what they
          call everybody and what everybody calls them — follows from the edges already here.
        </p>

        <div className="mt-6">
          <AddPersonForm people={graph.people} onAdd={addPerson} />
        </div>
      </section>

      {addedIds.size === 0 ? null : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-4">
          <p className="text-muted-foreground text-sm">
            You have added {addedIds.size} {addedIds.size === 1 ? 'person' : 'people'}. None of
            it is saved.
          </p>
          <Button variant="outline" size="sm" onClick={reset} className="min-h-11">
            Start Over
          </Button>
        </div>
      )}
    </div>
  );
}
