import { Handle, type NodeProps, Position } from '@xyflow/react';
import { Badge } from '@/components/ui/badge';

export interface PersonNodeData extends Record<string, unknown> {
  readonly name: string;
  /** How this person is related to whoever the tree is currently read from. */
  readonly relation: string;
  readonly born: number;
  readonly died?: number;
  readonly isFocus: boolean;
  readonly isAdded: boolean;
}

/**
 * One person on the canvas.
 *
 * The relation is the only value on the card that changes when the focus moves, so it is the
 * only one given a badge; the name and the dates are fixed fact and are set quieter.
 *
 * Handles are logical in intent but physical in the API — React Flow positions them by
 * `Position.Top` and friends, and there is no inline-axis equivalent. Parentage runs top to
 * bottom, which is a block-axis relationship and so is unaffected by RTL; partnership runs
 * along the inline axis and would need mirroring if this canvas ever ships in an RTL locale.
 */
export function PersonNode({ data }: NodeProps & { readonly data: PersonNodeData }) {
  const living = data.died === undefined;

  return (
    <div
      className={`w-44 rounded-xl border px-3 py-2.5 text-start shadow-lg transition-colors ${
        data.isFocus
          ? 'border-primary bg-primary/15 shadow-primary/20'
          : 'border-border bg-card shadow-black/40'
      }`}
    >
      {/* Parentage only. Not connectable: the demo edits through the form, not by dragging. */}
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={false}
        className="opacity-0"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="opacity-0"
      />
      <Handle
        type="source"
        id="partner-end"
        position={Position.Right}
        isConnectable={false}
        className="opacity-0"
      />
      <Handle
        type="target"
        id="partner-start"
        position={Position.Left}
        isConnectable={false}
        className="opacity-0"
      />

      <p className="truncate font-heading font-semibold text-sm leading-tight">{data.name}</p>

      <Badge
        variant={data.isFocus ? 'secondary' : 'default'}
        className="mt-1.5 bg-primary/15 text-primary"
      >
        {data.isFocus ? 'You are here' : data.relation}
      </Badge>

      <p className="mt-1.5 text-[11px] text-muted-foreground tabular-nums">
        {living ? `b. ${data.born}` : `${data.born}–${data.died}`}
        {data.isAdded ? ' · added by you' : ''}
      </p>
    </div>
  );
}
