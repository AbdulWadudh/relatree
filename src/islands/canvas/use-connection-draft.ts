import type { FinalConnectionState } from '@xyflow/react';
import { useCallback, useState } from 'react';
import { defaultKindFor, type LinkRole, planLinks } from '@/lib/canvas/link-roles';
import type { RelationKind } from '@/lib/canvas/relation-kinds';
import type { Point } from '@/lib/layout/generational';

/**
 * A connection dragged out of a card, and what it turns into.
 *
 * The gesture says two of the three things a relation needs: which card it started from, and roughly
 * where the other end belongs. Who that other person *is* to this one — parent, child, sibling,
 * partner — is chosen in the menu that opens on drop, because encoding it in which of four connectors
 * the drag left by cost more in screen clutter than it saved in taps. `lib/canvas/link-roles.ts` owns
 * the rule; this only holds the pending gesture and forwards the rows it produces.
 *
 * It owns no graph state. Every mutation leaves through a callback, so the rules in
 * `lib/canvas/graph-edit.ts` remain the only thing that decides whether a relation is allowed.
 */

export interface PendingConnection {
  readonly fromId: string;
  /** Where to put the menu, in the canvas wrapper's own coordinates. */
  readonly at: Point;
  /** Where the dropped end landed, in flow coordinates, so a new card appears under the pointer. */
  readonly flow: Point;
}

interface ConnectionDraftOptions {
  readonly onLink: (source: string, target: string, kind: RelationKind) => void;
  /** Returns the new person's id, or null if the rules refused. */
  readonly onCreatePerson: () => string | null;
  /** Records where a brand-new card should appear, before the layout gets a chance to place it. */
  readonly onPlace: (id: string, position: Point) => void;
  readonly onOpenPerson: (id: string) => void;
  /** Everyone recorded as a parent of this person. A sibling needs them; nothing else does. */
  readonly parentsOf: (id: string) => readonly string[];
  readonly nameOf: (id: string) => string;
  /** Shown when a gesture cannot be expressed — a sibling for somebody with no parents. */
  readonly onRefuse: (reason: string) => void;
}

/**
 * Client coordinates of whichever pointer ended the gesture.
 *
 * A touch is gone from `touches` by the time the gesture ends, so the position has to come from
 * `changedTouches` — reading `touches[0]` yields undefined on a phone, which is where this gesture
 * matters most.
 */
function clientPointOf(event: MouseEvent | TouchEvent): Point | null {
  if ('clientX' in event) return { x: event.clientX, y: event.clientY };
  const touch = event.changedTouches.item(0) ?? event.touches.item(0);
  return touch === null ? null : { x: touch.clientX, y: touch.clientY };
}

export function useConnectionDraft(options: ConnectionDraftOptions) {
  const { onLink, onCreatePerson, onPlace, onOpenPerson, parentsOf, nameOf, onRefuse } =
    options;

  const [pending, setPending] = useState<PendingConnection | null>(null);
  /*
   * Both persist across drops. Somebody entering a family enters several of the same shape in a row —
   * three children, then two siblings — so resetting the choice every time would be busywork.
   */
  const [role, setRole] = useState<LinkRole>('child');
  const [kind, setKind] = useState<RelationKind>('parentage:biological');

  const cancel = useCallback(() => setPending(null), []);

  /** Switching role invalidates the kind: parentage kinds are not partnership kinds. */
  const chooseRole = useCallback((next: LinkRole) => {
    setRole(next);
    setKind(defaultKindFor(next));
  }, []);

  /** Applies a plan, or reports why there is none. Each row still goes through the edit rules. */
  const commit = useCallback(
    (fromId: string, otherId: string) => {
      const plan = planLinks({
        role,
        kind,
        selfId: fromId,
        otherId,
        parentsOfSelf: parentsOf(fromId),
        selfName: nameOf(fromId),
      });
      if (!plan.ok) {
        onRefuse(plan.reason);
        return false;
      }
      for (const link of plan.links) onLink(link.source, link.target, link.kind);
      return true;
    },
    [role, kind, parentsOf, nameOf, onRefuse, onLink],
  );

  const begin = useCallback(
    (event: MouseEvent | TouchEvent, state: FinalConnectionState, bounds: DOMRect | null) => {
      /*
       * A drop on a card is a real connection and `onConnect` has already dealt with it; only an
       * empty-space drop gets a menu. `fromNode` is null for the no-connection variant of the state,
       * which is what makes this narrow to the branch that has a `to` position at all.
       */
      if (state.toNode !== null || state.fromNode === null) return;

      const client = clientPointOf(event);
      if (client === null || state.to === null) return;

      setPending({
        fromId: state.fromNode.id,
        at: { x: client.x - (bounds?.left ?? 0), y: client.y - (bounds?.top ?? 0) },
        flow: state.to,
      });
    },
    [],
  );

  const linkExisting = useCallback(
    (otherId: string) => {
      if (pending === null) return;
      if (commit(pending.fromId, otherId)) setPending(null);
    },
    [pending, commit],
  );

  const createAndLink = useCallback(() => {
    if (pending === null) return;

    /*
     * Checked before the person is created, so a refused sibling does not leave an orphan card on the
     * canvas. The plan is deterministic, so asking it twice costs nothing.
     */
    const rehearsal = planLinks({
      role,
      kind,
      selfId: pending.fromId,
      otherId: 'pending',
      parentsOfSelf: parentsOf(pending.fromId),
      selfName: nameOf(pending.fromId),
    });
    if (!rehearsal.ok) {
      onRefuse(rehearsal.reason);
      return;
    }

    const id = onCreatePerson();
    if (id === null) return;

    // Placed where the line was dropped rather than wherever the layout would have put them.
    onPlace(id, pending.flow);
    commit(pending.fromId, id);
    setPending(null);
    onOpenPerson(id);
  }, [
    pending,
    role,
    kind,
    parentsOf,
    nameOf,
    onRefuse,
    onCreatePerson,
    onPlace,
    commit,
    onOpenPerson,
  ]);

  /** A drop that *did* land on a card uses whatever role and kind are currently selected. */
  const linkDirect = useCallback(
    (fromId: string, otherId: string) => {
      commit(fromId, otherId);
    },
    [commit],
  );

  return {
    pending,
    role,
    setRole: chooseRole,
    kind,
    setKind,
    begin,
    cancel,
    linkExisting,
    createAndLink,
    linkDirect,
  };
}
