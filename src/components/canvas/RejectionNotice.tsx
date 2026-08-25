import { Panel } from '@xyflow/react';

/**
 * What the canvas says when an edit was refused.
 *
 * `role="alert"` because this reports an action that did *not* happen: the user asked for something,
 * the rules in `lib/canvas/graph-edit.ts` declined, and nothing on screen changed to show it. Silence
 * there reads as a broken canvas rather than a rejected edit, so this has to interrupt.
 *
 * Not a toast. A toast is transient and takes no focus, and this is the outcome of a deliberate
 * action the user is still looking at.
 */

interface RejectionNoticeProps {
  readonly message: string;
  readonly onDismiss: () => void;
}

export function RejectionNotice({ message, onDismiss }: RejectionNoticeProps) {
  return (
    <Panel position="top-center">
      <p
        role="alert"
        className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-popover px-3 py-2 text-[11px] text-destructive leading-snug shadow-md"
      >
        <span className="flex-1">{message}</span>
        <button type="button" onClick={onDismiss} className="shrink-0 underline">
          Dismiss
        </button>
      </p>
    </Panel>
  );
}
