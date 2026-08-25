import { PersonPopover } from '@/components/canvas/PersonPopover';
import type { CanvasPerson, CanvasSeed } from '@/components/canvas/types';
import type { RelationKind } from '@/lib/canvas/relation-kinds';
import { popoverRelations } from './popover-relations';
import type { useGraphEditing } from './use-graph-editing';
import type { usePaletteOverrides } from './use-palette-overrides';

/**
 * Binds the node-anchored editor to the two things that can change a tree.
 *
 * Nothing but wiring: `PersonPopover` is a presentation component that knows about people and
 * relations, `useGraphEditing` owns the rules, and `usePaletteOverrides` owns colour. Extracted from
 * `FamilyCanvas` when that file crossed the line ceiling, and the seam is the honest one — twelve
 * callbacks that only ever forward.
 */

interface PersonEditorProps {
  readonly person: CanvasPerson;
  readonly seed: CanvasSeed;
  readonly isFocus: boolean;
  readonly editor: ReturnType<typeof useGraphEditing>;
  readonly palette: ReturnType<typeof usePaletteOverrides>;
  readonly onReadFrom: (id: string) => void;
  readonly onClose: () => void;
}

export function PersonEditor({
  person,
  seed,
  isFocus,
  editor,
  palette,
  onReadFrom,
  onClose,
}: PersonEditorProps) {
  return (
    <PersonPopover
      nodeId={person.id}
      person={person}
      relations={popoverRelations(seed, person.id)}
      isFocus={isFocus}
      colorOf={palette.hexOf}
      onChange={(patch) => editor.editPerson(person.id, patch)}
      onChangeKind={(relationId: string, kind: RelationKind) =>
        editor.changeRelationKind(relationId, kind)
      }
      onRecolour={palette.setColor}
      onResetColour={palette.resetKind}
      onRemoveRelation={editor.deleteRelation}
      onReadFrom={() => onReadFrom(person.id)}
      onDelete={() => {
        editor.deletePerson(person.id);
        onClose();
      }}
      onClose={onClose}
    />
  );
}
