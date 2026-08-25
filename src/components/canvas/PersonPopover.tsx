import { NodeToolbar, Position, useInternalNode, useStore, useViewport } from '@xyflow/react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { RelationKind } from '@/lib/canvas/relation-kinds';
import { PersonFields } from './PersonFields';
import { RelationRow } from './RelationRow';
import type { CanvasPerson } from './types';

/**
 * Everything you can do to a person, anchored to their card.
 *
 * ## Why this replaced a side panel
 *
 * The first version put these controls in a `Resizable` panel beside the canvas. It followed the
 * project's primitives table and was still the wrong shape: a third of the screen went to a form
 * about a card you then had to hunt for, the graph refit and moved every time it opened, and the
 * thing being edited sat nowhere near the controls editing it. Editing a node belongs at the node.
 *
 * `NodeToolbar` rather than a generic popover, because it is built for this: it tracks the node as
 * the viewport pans, hides when the node scrolls out of view, and — critically — does **not** scale
 * with zoom, so the form stays readable however far out you are. A popover would need all three
 * behaviours rebuilt, and this canvas has no popover primitive installed.
 *
 * ## Why the placement flips
 *
 * Anchored below the card by default, above it when the card sits low in the viewport. Bottom-only
 * placement put the editor half off the screen for anyone on the bottom row — its actions were
 * simply unreachable, which the capped height and internal scroll did not fix because the overflow
 * was the *anchor*, not the content. The decision is made from the store's own numbers (node
 * position, zoom, pan, container height) rather than by measuring the DOM, so it costs no layout
 * read and is correct on the first paint instead of after a correction.
 *
 * ## Why there is no edit mode any more
 *
 * There used to be an Edit toggle, and a tap meant "re-read the tree from here" until you flipped
 * it, after which the same tap meant "select for editing". Two meanings for one gesture behind a
 * switch is worse than one meaning: a tap now always opens this, and re-reading is a button inside
 * it. The connection nubs are always live, which is safe because they are 18px at the card's edge
 * while the whole card body still pans.
 */

export interface PopoverRelation {
  readonly id: string;
  readonly kind: RelationKind;
  readonly description: string;
  /**
   * The two people, order-independent — stable across a retype where `id` is not.
   *
   * A relation's id embeds its kind (`p:meera:rohan:parentage:step`), so changing the type mints a
   * new id, remounts the row and closes the expander the user was working in. Keying the open row
   * by the pair instead keeps it open through the change they just made.
   */
  readonly pairKey: string;
}

interface PersonPopoverProps {
  /** Passed explicitly so the callbacks can stay in the island instead of riding in node data. */
  readonly nodeId: string;
  readonly person: CanvasPerson;
  readonly relations: readonly PopoverRelation[];
  readonly isFocus: boolean;
  /** What the kind currently renders as, so the picker opens on that rather than on grey. */
  readonly colorOf: (kind: RelationKind) => string;
  readonly onChange: (patch: Partial<Omit<CanvasPerson, 'id'>>) => void;
  readonly onChangeKind: (relationId: string, kind: RelationKind) => void;
  readonly onRecolour: (kind: RelationKind, color: string) => void;
  readonly onResetColour: (kind: RelationKind) => void;
  readonly onRemoveRelation: (relationId: string) => void;
  readonly onReadFrom: () => void;
  readonly onDelete: () => void;
  readonly onClose: () => void;
}

/*
 * Literal ids. `useId` is unsafe in an island — HonoX hydrates each as its own React root, so the
 * server's counter and the client's disagree and a mismatched id silently unlinks `htmlFor` from
 * its input. One popover is open at a time, so fixed ids cannot collide.
 */
export function PersonPopover({
  nodeId,
  person,
  relations,
  isFocus,
  colorOf,
  onChange,
  onChangeKind,
  onRecolour,
  onResetColour,
  onRemoveRelation,
  onReadFrom,
  onDelete,
  onClose,
}: PersonPopoverProps) {
  const [openPair, setOpenPair] = useState<string | null>(null);

  const node = useInternalNode(nodeId);
  const { y: panY, zoom } = useViewport();
  const flowHeight = useStore((state) => state.height);
  const cardScreenY = (node?.internals.positionAbsolute.y ?? 0) * zoom + panY;
  // 0.55 rather than 0.5: the editor is taller than it is tall-ish, so it wants flipping slightly
  // before the true midpoint.
  const placement = cardScreenY > flowHeight * 0.55 ? Position.Top : Position.Bottom;

  return (
    <NodeToolbar
      nodeId={nodeId}
      isVisible={true}
      position={placement}
      offset={14}
      /*
       * `nodrag nopan nowheel` — this is a form sitting on a pannable, zoomable surface. Without
       * them a drag inside it pans the canvas and a scroll over it zooms.
       */
      className="nodrag nopan nowheel"
    >
      {/*
        The cap goes on the scroll *viewport*, not on this box.

        Putting `max-height` here and letting the `ScrollArea` fill it with `flex-1` walked straight
        into the flexbox percentage-height trap: the viewport's `height: 100%` had no definite
        parent height to resolve against, so it took its content height — 479px inside a 309px
        parent — and the footer rendered outside the rounded border. Capping the viewport gives it a
        real constraint, so it scrolls, and this box then sizes to the header plus whatever the
        viewport settled on. `NodeToolbar` anchors below the card, so a person low in the viewport
        got an editor that ran off the bottom of the screen with its actions unreachable — visible
        the first time it was opened on a bottom-row card. The header stays put and the body scrolls,
        which is the same rule the app shell follows: chrome is `shrink-0`, content scrolls.
      */}
      <section
        aria-label={`Edit ${person.name}`}
        className="flex w-64 max-w-[85vw] flex-col overflow-hidden rounded-xl border border-border bg-popover text-start shadow-xl"
      >
        <header className="flex shrink-0 items-center justify-between gap-2 border-border border-b px-2.5 py-1">
          <h2 className="truncate font-heading font-semibold text-sm">{person.name}</h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="-me-1 h-8 px-2 text-xs"
          >
            Done
          </Button>
        </header>

        <ScrollArea className="[&_[data-slot=scroll-area-viewport]]:max-h-[min(18rem,46vh)]">
          <div className="space-y-1.5 p-2">
            <PersonFields person={person} onChange={onChange} />

            <div className="border-border border-t pt-1.5">
              <h3 className="font-medium text-[11px] text-muted-foreground">
                Relationships ({relations.length})
              </h3>
              {relations.length === 0 ? (
                <p className="mt-1 text-[11px] text-muted-foreground leading-snug">
                  None yet. Drag from the dot under a card onto another card.
                </p>
              ) : (
                <ul className="mt-1">
                  {relations.map((relation) => (
                    <RelationRow
                      key={relation.pairKey}
                      relationId={relation.id}
                      kind={relation.kind}
                      description={relation.description}
                      color={colorOf(relation.kind)}
                      open={openPair === relation.pairKey}
                      onToggle={() =>
                        setOpenPair((current) =>
                          current === relation.pairKey ? null : relation.pairKey,
                        )
                      }
                      onChangeKind={onChangeKind}
                      onRecolour={onRecolour}
                      onResetColour={onResetColour}
                      onRemove={onRemoveRelation}
                    />
                  ))}
                </ul>
              )}
            </div>
          </div>
        </ScrollArea>
        {/*
          Pinned, not scrolled. These are the panel's primary actions and the rule for a panel is
          that chrome is static while the content beneath it scrolls — a Remove Person button that
          slides out of reach behind five relationships is the same bug as a footer outside the box.
        */}
        <div className="shrink-0 border-border border-t px-2 py-1.5">
          <div className="flex items-center justify-between gap-1.5">
            {isFocus ? null : (
              <Button variant="outline" size="sm" onClick={onReadFrom} className="h-8 text-xs">
                Read From Here
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={onDelete}
              className="h-8 text-destructive text-xs"
              aria-label={`Remove ${person.name} and their relationships`}
            >
              Remove Person
            </Button>
          </div>
        </div>
      </section>
    </NodeToolbar>
  );
}
