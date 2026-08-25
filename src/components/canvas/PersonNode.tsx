import { Handle, type NodeProps, Position } from '@xyflow/react';
import type { CSSProperties } from 'react';
import { categoryVariableNames } from '@/lib/canvas/kinship-palette';
import type { FamilySide, KinshipCategory } from '@/lib/relations';
import { PersonAvatar } from './PersonAvatar';

export interface PersonNodeData extends Record<string, unknown> {
  readonly name: string;
  /**
   * Opens this person's editor.
   *
   * A callback in node data rather than a `ReactFlow` handler, because the click target has to
   * be a real `<button>` for Enter and Space to work — see below. Node data is built inside the
   * island and never crosses the SSR boundary, so the rule about islands taking only plain
   * serializable props does not apply to it.
   */
  readonly onOpen: (id: string) => void;
  /** The kinship term, e.g. "Nana". Changes whenever the focus moves. */
  readonly relation: string;
  /** The group that term belongs to. Decides the badge's colour. */
  readonly category: KinshipCategory;
  /** Which branch this person sits on, relative to the focus. Decides the avatar ring. */
  readonly side: FamilySide;
  /** Pre-rendered by the caller, because an age depends on the current year. See `age.ts`. */
  readonly ageLabel: string;
  readonly born: number;
  readonly died?: number;
  readonly photoUrl?: string;
  readonly isFocus: boolean;
  readonly isAdded?: boolean;
}

/**
 * One person, with one connection point.
 *
 * ## Why one, and not four
 *
 * There were four for a while — up for a parent, down for a child, a flank each for the same
 * generation — so that a drag could say what it meant without asking. On screen it was worse than the
 * idea: twelve nubs across a thirteen-person tree, crowding the very cards they annotated, and the
 * connector a line left by bore no relation to where the line was actually drawn, because a couple's
 * descent leaves from between the two cards. The role is a control in the drop menu now; see
 * `lib/canvas/link-roles.ts`.
 *
 * The one handle is `type="source"` and the canvas runs `ConnectionMode.Loose`, which is what lets a
 * single element serve as both ends of an edge. Reading `getEdgePosition` in `@xyflow/system`
 * (installed with `@xyflow/react` 12.11.3): a source is looked up in `handleBounds.source`, and a
 * target in `handleBounds.target` under Strict but in **`target` concatenated with `source`** under
 * Loose. A source and a target handle overlaid at one coordinate would be two elements pretending to
 * be one point.
 *
 * `Position.Bottom` picks which edge of the handle's own box is reported. It is not a claim about
 * which side a relationship leaves from — `lib/canvas/junction-path.ts` derives every drawn path from
 * card geometry, and only the connection *preview* follows the nub.
 *
 * ## Why the click target is a real button
 *
 * Re-reading the tree from someone is the canvas's one action, and `onNodeClick` fires for the
 * pointer only — so on its own it is a gesture with no keyboard equivalent. React Flow's own keyboard
 * path selects the focused node on Enter, but driving focus from selection does not work here:
 * changing the focal person rebuilds every node object, which wipes the selection that triggered the
 * change and leaves the two fighting each other.
 *
 * A `<button>` avoids all of it. Enter, Space and a tap are the same event and the focus ring is the
 * platform's. It is an overlay rather than a wrapper because a `<button>` may only contain phrasing
 * content, and the card's `<p>` elements are not.
 *
 * ## The three colour channels, and why they don't collide
 *
 * The **badge** is filled by kinship category, so grandparents scan as one group and cousins as
 * another. The **avatar ring** carries which side of the family the person is on. The **edges** carry
 * relation kind. Three channels on one screen only works because each has its own shape — a chip, a
 * ring, a stroke — and because none of them is the sole carrier of its meaning: the badge says its
 * term in words, the side is derivable from the tree, and the strokes keep their dash patterns.
 */

/**
 * The connector, as a nub on the card's block-end edge.
 *
 * Not at the centre, which was the first attempt: the middle of a card is exactly where a finger
 * lands to select somebody, so a nub there swallowed every tap and the editor never opened. Dropping
 * is far more forgiving than 16px suggests — the canvas sets a large `connectionRadius`, so a
 * connection snaps to whichever card it lands near.
 */
const NUB: CSSProperties = {
  insetInlineStart: '50%',
  insetInlineEnd: 'auto',
  top: 'auto',
  bottom: 0,
  width: 16,
  height: 16,
  minWidth: 16,
  minHeight: 16,
  // `insetInlineStart` has already mirrored for RTL, so the half-translate is purely geometric.
  transform: 'translate(-50%, 50%)',
  borderRadius: 9999,
  background: 'var(--primary)',
  boxShadow: '0 0 0 2px var(--background)',
  border: 0,
  pointerEvents: 'all',
  cursor: 'crosshair',
  zIndex: 20,
  opacity: 1,
};

export const PERSON_CONNECTOR = 'connector';

export function PersonNode({ id, data }: NodeProps & { readonly data: PersonNodeData }) {
  const badge = categoryVariableNames(data.isFocus ? 'self' : data.category);

  return (
    <div
      className={`relative w-44 rounded-xl border px-2.5 py-2 text-start shadow-lg transition-colors has-[button:focus-visible]:outline-2 has-[button:focus-visible]:outline-ring has-[button:focus-visible]:outline-offset-2 ${
        data.isFocus
          ? 'border-primary bg-primary/10 shadow-primary/20'
          : 'border-border bg-card shadow-black/20'
      }`}
    >
      {/*
        The whole card is the target — 176x96, well past the 44px minimum. `inset-0` is
        direction-agnostic, so it needs no RTL counterpart.

        No `nodrag`, and that omission is the point.

        This button covers the whole card, so marking it `nodrag` marked the *card* undraggable —
        every press landed on a no-drag zone and only the 2px of border outside the button could
        start a drag. The canvas looked deliberately locked. Without it a press starts a drag and a
        press that does not move is still a click, because the canvas sets `nodeDragThreshold`.

        `pointer-events-auto` is the other load-bearing one: React Flow computes
        `hasPointerEvents = isSelectable || isDraggable || onClick || onMouse*` and writes
        `pointer-events: none` onto the node wrapper when all are false, which this canvas makes
        true — so the pane behind won every hit test and the button did nothing to a tap while
        still working from the keyboard. `nodrag`: keeps a press from starting a node drag. No
        `nopan`, deliberately — on a phone most of the canvas *is* cards, so a card that
        swallowed the pan gesture would leave nowhere to drag from.
      */}
      <button
        type="button"
        className="pointer-events-auto absolute inset-0 z-10 cursor-grab rounded-xl outline-none active:cursor-grabbing"
        onClick={() => data.onOpen(id)}
        aria-label={`Open ${data.name}, ${data.relation}`}
      />
      <Handle
        type="source"
        id={PERSON_CONNECTOR}
        position={Position.Bottom}
        isConnectable={true}
        style={NUB}
        title={`Draw a relationship from ${data.name}`}
        /*
         * A drag target with no keyboard path, so it is hidden from assistive technology rather than
         * left as an unreachable stop. Everything it can do is reachable from the editor, which is
         * why hiding it is not the same as removing the capability.
         */
        aria-hidden={true}
      />

      <div className="flex items-start gap-2">
        <PersonAvatar
          name={data.name}
          {...(data.photoUrl === undefined ? {} : { photoUrl: data.photoUrl })}
          side={data.side}
          isFocus={data.isFocus}
        />

        {/* `min-w-0` so the name can truncate instead of widening the card. */}
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading font-semibold text-sm leading-tight">
            {data.name}
          </p>

          <span
            className="mt-1 inline-flex max-w-full items-center truncate rounded-full px-1.5 py-0.5 font-medium text-[11px] leading-tight"
            style={{ color: `var(${badge.ink})`, backgroundColor: `var(${badge.fill})` }}
          >
            {data.isFocus ? 'You are here' : data.relation}
          </span>
        </div>
      </div>

      {/*
        Age leads and the year follows in brackets, because "34" answers the question a reader
        actually has and "1990" is the evidence for it. A living person's age is approximate to
        the year — see `age.ts` on why it is computed from a year and passed in rather than read
        off a clock in here.
      */}
      <p className="mt-1.5 truncate text-[11px] text-muted-foreground tabular-nums">
        {data.ageLabel}
        {data.died === undefined ? ` · b. ${data.born}` : ''}
        {data.isAdded === true ? ' · added by you' : ''}
      </p>
    </div>
  );
}
