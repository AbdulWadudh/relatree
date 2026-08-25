import { Cancel01Icon, UserAdd01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  isLinkRole,
  kindLabel,
  kindsFor,
  LINK_ROLES,
  type LinkRole,
  ROLE_LABEL,
} from '@/lib/canvas/link-roles';
import type { RelationKind } from '@/lib/canvas/relation-kinds';
import type { CanvasPerson } from './types';

/**
 * What a line dragged into empty space offers: a new person, or an existing one.
 *
 * Dropping a connection on the pane used to do nothing at all, which wasted the most direct gesture
 * on the canvas. The drag already said where the other end belongs, so this asks only for the rest.
 *
 * ## Why the role is a control here
 *
 * It was briefly a property of the gesture instead: four connectors per card, up for a parent, down
 * for a child, a flank each for the same generation. That put twelve nubs on a thirteen-person tree
 * and made the cards harder to read than the taps it saved were worth. Asking here costs one control
 * and keeps the card clean — see `lib/canvas/link-roles.ts`.
 *
 * A sibling has no kind control, because a sibling is not a stored relation to qualify: it is one
 * biological parentage row per parent the dragged-from person already has.
 */

interface ConnectionMenuProps {
  /** Where the drop happened, in the canvas wrapper's own coordinates. */
  readonly at: { readonly x: number; readonly y: number };
  readonly fromName: string;
  readonly role: LinkRole;
  readonly onRoleChange: (role: LinkRole) => void;
  readonly kind: RelationKind;
  readonly onKindChange: (kind: RelationKind) => void;
  /** Everyone the line could reach: the whole tree except the person it started from. */
  readonly candidates: readonly CanvasPerson[];
  readonly onCreate: () => void;
  readonly onConnect: (id: string) => void;
  readonly onClose: () => void;
}

/*
 * Literal ids. `useId` is unsafe in an island -- HonoX hydrates each as its own React root, so the
 * server's counter and the client's disagree. One menu is open at a time, so these cannot collide.
 */
const FIELD = { role: 'cm-role', kind: 'cm-kind', person: 'cm-person' } as const;

export function ConnectionMenu({
  at,
  fromName,
  role,
  onRoleChange,
  kind,
  onKindChange,
  candidates,
  onCreate,
  onConnect,
  onClose,
}: ConnectionMenuProps) {
  const kinds = kindsFor(role);

  return (
    /*
     * `nodrag nopan nowheel`: React Flow's escape hatches. Without them a drag inside the menu pans
     * the canvas underneath and the wheel zooms it, which makes the person list impossible to use.
     */
    <div
      className="nodrag nopan nowheel absolute z-20 w-60 rounded-xl border bg-popover p-2 shadow-lg"
      style={{ insetInlineStart: at.x, insetBlockStart: at.y }}
    >
      <header className="flex items-center justify-between gap-2 pb-1.5">
        <p className="truncate text-[11px] text-muted-foreground">
          Related to <span className="font-medium text-foreground">{fromName}</span>
        </p>
        <Button
          size="icon"
          variant="ghost"
          className="size-6 shrink-0"
          onClick={onClose}
          aria-label="Cancel"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={14} strokeWidth={2} aria-hidden={true} />
        </Button>
      </header>

      <div className="grid gap-1.5">
        <div>
          <label htmlFor={FIELD.role} className="text-[10px] text-muted-foreground">
            They are the
          </label>
          <Select
            value={role}
            onValueChange={(value) => {
              if (isLinkRole(value)) onRoleChange(value);
            }}
          >
            <SelectTrigger id={FIELD.role} className="mt-0.5 h-8 w-full text-xs">
              <SelectValue>{ROLE_LABEL[role]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {LINK_ROLES.map((candidate) => (
                <SelectItem key={candidate} value={candidate} className="text-xs">
                  {ROLE_LABEL[candidate]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {kinds.length === 0 ? (
          <p className="text-[10px] text-muted-foreground leading-snug">
            A sibling is recorded by sharing {fromName}&rsquo;s parents.
          </p>
        ) : (
          <div>
            <label htmlFor={FIELD.kind} className="text-[10px] text-muted-foreground">
              Kind
            </label>
            <Select
              value={kind}
              onValueChange={(value) => {
                const next = kinds.find((candidate) => candidate === value);
                if (next !== undefined) onKindChange(next);
              }}
            >
              <SelectTrigger id={FIELD.kind} className="mt-0.5 h-8 w-full text-xs">
                <SelectValue>{kindLabel(kind)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {kinds.map((candidate) => (
                  <SelectItem key={candidate} value={candidate} className="text-xs">
                    {kindLabel(candidate)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <Button size="sm" className="h-8 w-full text-xs" onClick={onCreate}>
          <HugeiconsIcon icon={UserAdd01Icon} size={14} strokeWidth={2} aria-hidden={true} />
          Add a new person
        </Button>

        <div>
          <label htmlFor={FIELD.person} className="text-[10px] text-muted-foreground">
            Or connect to someone already here
          </label>
          <Select
            value=""
            onValueChange={(value) => {
              // Base UI reports a cleared selection as null; only a real choice is a connection.
              if (value !== null) onConnect(value);
            }}
          >
            <SelectTrigger id={FIELD.person} className="mt-0.5 h-8 w-full text-xs">
              <SelectValue placeholder="Choose a person…" />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((person) => (
                <SelectItem key={person.id} value={person.id} className="text-xs">
                  {person.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}
