import { useCallback, useMemo, useState } from 'react';
import type { CanvasPerson, CanvasSeed } from '@/components/canvas/types';
import {
  addPerson,
  addRelation,
  changeRelationKind,
  derivePersonId,
  type EditResult,
  reconnectRelation,
  removePerson,
  removeRelation,
  updatePerson,
} from '@/lib/canvas/graph-edit';
import type { RelationKind } from '@/lib/canvas/relation-kinds';

/**
 * The editable canvas graph: current seed, an undo stack, and the last rejection.
 *
 * Every rule lives in `lib/canvas/graph-edit.ts` and is pure. This hook is the thin layer that
 * holds the result, remembers the previous states, and keeps the reason an edit was refused so
 * the interface can say it. It decides nothing itself.
 *
 * ## Undo, not confirmation
 *
 * Removing a person takes their relationships with them, which is destructive enough to need a
 * guard. A confirmation dialog on every delete would make the ordinary case — fixing a mistake
 * you just made — cost two taps, so this keeps a bounded history instead. That is also the
 * pattern the interface guidelines ask for: a destructive action needs a confirmation *or* an
 * undo window, and undo is the one that does not punish correct use.
 *
 * ## Nothing is saved
 *
 * The edited seed lives here and nowhere else — no request, no database. There is no read path
 * for a real tree yet, so there is nothing to write back to, and a write that bypassed
 * `lib/db/mutations` would be the wrong thing to build. The canvas says so on screen.
 */

/** Deep enough to undo a slip, shallow enough that it is not a document history. */
const MAX_UNDO = 25;

export interface GraphEditing {
  readonly seed: CanvasSeed;
  readonly canUndo: boolean;
  /** The reason the last attempted edit was refused, or null. Cleared by the next success. */
  readonly rejection: string | null;
  readonly dismissRejection: () => void;
  readonly undo: () => void;
  readonly connect: (source: string, target: string, kind: RelationKind) => void;
  readonly reconnect: (relationId: string, end: 'source' | 'target', personId: string) => void;
  readonly deleteRelation: (relationId: string) => void;
  readonly changeRelationKind: (relationId: string, kind: RelationKind) => void;
  readonly deletePerson: (personId: string) => void;
  readonly createPerson: (name: string, born: number) => string | null;
  readonly editPerson: (personId: string, patch: Partial<Omit<CanvasPerson, 'id'>>) => void;
  /** True once anything has been changed, so the UI can say the edits are not saved. */
  readonly isDirty: boolean;
}

export function useGraphEditing(initial: CanvasSeed): GraphEditing {
  const [seed, setSeed] = useState(initial);
  const [history, setHistory] = useState<readonly CanvasSeed[]>([]);
  const [rejection, setRejection] = useState<string | null>(null);

  /*
   * One funnel for every edit, so the undo push and the rejection handling cannot be forgotten
   * at a call site. `apply` takes the *previous* seed from the setter rather than the closure,
   * because two edits in one tick would otherwise both branch off the same stale state.
   */
  const apply = useCallback((edit: (current: CanvasSeed) => EditResult) => {
    setSeed((current) => {
      const result = edit(current);
      if (!result.ok) {
        setRejection(result.rejection.message);
        return current;
      }
      setRejection(null);
      setHistory((past) => [...past, current].slice(-MAX_UNDO));
      return result.seed;
    });
  }, []);

  const undo = useCallback(() => {
    setHistory((past) => {
      const previous = past[past.length - 1];
      if (previous === undefined) return past;
      setSeed(previous);
      setRejection(null);
      return past.slice(0, -1);
    });
  }, []);

  const connect = useCallback(
    (source: string, target: string, kind: RelationKind) =>
      apply((current) =>
        addRelation(current, {
          source,
          target,
          // A union needs a status and a descent line does not; `active` is the only honest
          // default for something a person just drew.
          ...(kind.startsWith('partnership:') ? { status: 'active' as const } : {}),
          kind,
        }),
      ),
    [apply],
  );

  const reconnect = useCallback(
    (relationId: string, end: 'source' | 'target', personId: string) =>
      apply((current) => reconnectRelation(current, relationId, end, personId)),
    [apply],
  );

  const deleteRelation = useCallback(
    (relationId: string) => apply((current) => removeRelation(current, relationId)),
    [apply],
  );

  const changeKind = useCallback(
    (relationId: string, kind: RelationKind) =>
      apply((current) => changeRelationKind(current, relationId, kind)),
    [apply],
  );

  const deletePerson = useCallback(
    (personId: string) => apply((current) => removePerson(current, personId)),
    [apply],
  );

  /**
   * Returns the new person's id so the caller can select them immediately — someone who has just
   * added a person almost always wants to name them or attach them next.
   */
  const createPerson = useCallback(
    (name: string, born: number): string | null => {
      const taken = new Set(seed.people.map((person) => person.id));
      const id = derivePersonId(name, taken);
      const person: CanvasPerson = {
        id,
        name: name.trim().length > 0 ? name.trim() : 'Unnamed',
        sex: 'unspecified',
        born,
        place: 'Added here',
      };
      apply((current) => addPerson(current, person));
      return id;
    },
    [apply, seed.people],
  );

  const editPerson = useCallback(
    (personId: string, patch: Partial<Omit<CanvasPerson, 'id'>>) =>
      apply((current) => updatePerson(current, personId, patch)),
    [apply],
  );

  const isDirty = useMemo(
    () => seed.people !== initial.people || seed.relations !== initial.relations,
    [seed, initial],
  );

  return {
    seed,
    canUndo: history.length > 0,
    rejection,
    dismissRejection: () => setRejection(null),
    undo,
    connect,
    reconnect,
    deleteRelation,
    changeRelationKind: changeKind,
    deletePerson,
    createPerson,
    editPerson,
    isDirty,
  };
}
