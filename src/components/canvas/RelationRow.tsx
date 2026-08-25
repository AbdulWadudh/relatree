import { Cancel01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { HexColorPicker } from 'react-colorful';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cssVariableName, edgeSignature } from '@/lib/canvas/edge-palette';
import {
  PARENTAGE_KINDS,
  RELATIONSHIP_KINDS,
  type RelationKind,
  relationLabel,
} from '@/lib/canvas/relation-kinds';

/**
 * One relationship in a person's popover: what it is, what colour it is, and how to change either.
 *
 * ## Why the kind is changed here and not chosen before drawing
 *
 * The first version made you pick a relation kind from a toolbar *before* dragging a line, because
 * a dragged line carries no information about what it is. That is how a drawing tool works and it
 * is wrong for this: you are recording a fact about two people, not choosing a pen. A new line now
 * defaults to biological parentage — the overwhelmingly common case — and is corrected here, next
 * to the line it describes. That also removed a whole control from the canvas chrome.
 *
 * The swatch is the recolour affordance. Recolouring used to be a separate disclosure in a bar at
 * the bottom of the page, which meant finding a relation in a list of twelve while already looking
 * at the line you wanted to change.
 *
 * ## Why the rows are 32px and not 44px
 *
 * 44px is Apple's touch minimum and it was the wrong number here: five relationships at 44px each
 * were 220px of a 384px panel, so more than half of a person's editor was whitespace around five
 * short lines of text. WCAG 2.2 AA asks for 24x24 CSS px for a pointer target, which 32px clears
 * with room to spare, and the two controls on the row are the full-width swatch and an icon button
 * rather than anything fiddly. The word "Remove" became an X for the same reason — it was the
 * widest thing on the row and it repeated five times.
 */

export interface RelationRowProps {
  readonly relationId: string;
  readonly kind: RelationKind;
  readonly description: string;
  readonly color: string;
  /** Owned by the popover, keyed by the pair, so a retype does not close the panel. */
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly onChangeKind: (relationId: string, kind: RelationKind) => void;
  readonly onRecolour: (kind: RelationKind, color: string) => void;
  readonly onResetColour: (kind: RelationKind) => void;
  readonly onRemove: (relationId: string) => void;
}

const KIND_GROUPS: readonly {
  readonly label: string;
  readonly kinds: readonly RelationKind[];
}[] = [
  { label: 'Parent of', kinds: PARENTAGE_KINDS.map((k): RelationKind => `parentage:${k}`) },
  {
    label: 'Partner of',
    kinds: RELATIONSHIP_KINDS.map((k): RelationKind => `partnership:${k}`),
  },
];

const ALL_KINDS = KIND_GROUPS.flatMap((group) => group.kinds);

export function RelationRow({
  relationId,
  kind,
  description,
  color,
  open,
  onToggle,
  onChangeKind,
  onRecolour,
  onResetColour,
  onRemove,
}: RelationRowProps) {
  const signature = edgeSignature(kind);
  /* Derived from the relation, not `useId`, which is unsafe inside a HonoX island. */
  const kindFieldId = `relation-kind-${relationId}`;

  return (
    <li>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={kindFieldId}
          aria-label={`Change ${relationLabel(kind)}: colour and type`}
          className="flex size-8 shrink-0 items-center justify-center rounded outline-none focus-visible:ring-2 focus-visible:ring-ring hover:bg-accent"
        >
          <svg width={22} height={10} viewBox="0 0 22 10" aria-hidden={true} focusable={false}>
            <line
              x1={1}
              y1={5}
              x2={21}
              y2={5}
              stroke={`var(${cssVariableName(kind)})`}
              strokeWidth={signature.width}
              strokeDasharray={signature.dash}
              strokeLinecap="round"
            />
          </svg>
        </button>

        <span className="min-w-0 flex-1 truncate text-[11px] leading-tight">{description}</span>

        <Button
          variant="ghost"
          size="sm"
          className="size-8 shrink-0 p-0 text-muted-foreground hover:text-destructive"
          onClick={() => onRemove(relationId)}
          aria-label={`Remove relationship: ${description}`}
        >
          {/* Decorative: the button's own `aria-label` already names what it removes. */}
          <HugeiconsIcon icon={Cancel01Icon} size={14} strokeWidth={2} aria-hidden={true} />
        </Button>
      </div>

      {/* Kept in the DOM so `aria-controls` always resolves to something. */}
      <div id={kindFieldId} hidden={!open}>
        {open ? (
          <div className="mt-1 mb-2 space-y-2 rounded-md bg-muted/50 p-2">
            {/* Registry `Select`. A native one ignores the theme and looks like the OS. */}
            <Select
              value={kind}
              onValueChange={(value) => {
                const next = ALL_KINDS.find((candidate) => candidate === value);
                if (next !== undefined && next !== kind) onChangeKind(relationId, next);
              }}
            >
              <SelectTrigger
                aria-label={`Relationship type, currently ${relationLabel(kind)}`}
                className="h-9 w-full text-xs"
              >
                <SelectValue>{relationLabel(kind)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {KIND_GROUPS.map((group) => (
                  <SelectGroup key={group.label}>
                    <SelectLabel className="text-[11px]">{group.label}</SelectLabel>
                    {group.kinds.map((candidate) => (
                      <SelectItem key={candidate} value={candidate} className="text-xs">
                        {relationLabel(candidate)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>

            <HexColorPicker
              color={color}
              onChange={(next) => onRecolour(kind, next)}
              style={{ width: '100%', height: '6rem' }}
            />

            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] text-muted-foreground">
                Colour applies to every {relationLabel(kind).toLocaleLowerCase()}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="h-8 shrink-0 text-[11px]"
                onClick={() => onResetColour(kind)}
              >
                Reset
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </li>
  );
}
