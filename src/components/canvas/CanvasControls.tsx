import { Panel } from '@xyflow/react';
import { Button } from '@/components/ui/button';

/**
 * The only chrome that floats over the canvas.
 *
 * Two actions, cornered, because neither has a person to hang off: adding somebody happens before
 * there is a card to open, and undo applies to whatever was last done anywhere. Everything else the
 * canvas can do lives in the editor anchored to a card — see `PersonPopover`.
 *
 * Kept small on purpose. A large floating panel here was a real bug once: `elementFromPoint` over a
 * card behind it returned the panel, so tapping a person selected nothing and the whole editing
 * flow looked broken.
 */

interface CanvasControlsProps {
  readonly onAddPerson: () => void;
  readonly canUndo: boolean;
  readonly onUndo: () => void;
  /** Set once anything has changed, since none of it is persisted yet. */
  readonly isDirty: boolean;
}

export function CanvasControls({ onAddPerson, canUndo, onUndo, isDirty }: CanvasControlsProps) {
  return (
    <Panel position="top-right" className="flex items-center gap-1.5">
      {isDirty ? (
        <span className="me-1 rounded bg-muted/90 px-1.5 py-0.5 text-[10px] text-muted-foreground">
          Not saved
        </span>
      ) : null}
      <Button
        size="sm"
        variant="secondary"
        className="min-h-11 shadow-sm"
        onClick={onAddPerson}
      >
        Add Person
      </Button>
      <Button
        size="sm"
        variant="secondary"
        className="min-h-11 shadow-sm"
        onClick={onUndo}
        disabled={!canUndo}
      >
        Undo
      </Button>
    </Panel>
  );
}
