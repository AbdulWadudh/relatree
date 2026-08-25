import {
  PARENTAGE_KINDS,
  RELATIONSHIP_KINDS,
  type RelationKind,
  relationLabel,
} from './relation-kinds';

/**
 * Who the far end of a new line is: a parent, a child, a sibling, or a partner.
 *
 * ## Why this is chosen and not inferred from the gesture
 *
 * It was inferred, briefly. Each card grew four connectors — up for a parent, down for a child, a
 * flank each for the same generation — so the drag itself said which. It read well in the abstract
 * and was worse in the hand: four nubs per card put twelve dots on the screen at once, they crowded
 * the card they were meant to annotate, and the anchor a line *left* by had nothing to do with where
 * the line was *drawn*, so a descent leaving the couple's midpoint appeared to start nowhere near the
 * connector it came from. Cheap to state as a rule, expensive to look at.
 *
 * One connector per card, and the role is a control in the menu that already opens on drop. Same
 * number of decisions, none of them encoded in a target the user has to hit.
 *
 * Pure, so the rule is testable and identical on both sides of the wire. Nothing here knows about
 * React Flow.
 *
 * ## Siblings are not an edge
 *
 * The schema stores parentage and partnership. A sibling is *derived* — same parents — so "add a
 * sibling" cannot be one row. It is one parentage row per parent the dragged-from person already has,
 * which is why it can fail: somebody with no recorded parents has nothing to share, and the honest
 * answer is to say so rather than to invent a parent to hang the sibling off.
 */

export const LINK_ROLES = ['parent', 'child', 'sibling', 'partner'] as const;

export type LinkRole = (typeof LINK_ROLES)[number];

/** How the role reads in the menu, phrased from the far end: "they are the parent". */
export const ROLE_LABEL: Readonly<Record<LinkRole, string>> = {
  parent: 'Parent',
  child: 'Child',
  sibling: 'Sibling',
  partner: 'Partner',
};

export function isLinkRole(value: unknown): value is LinkRole {
  return typeof value === 'string' && LINK_ROLES.some((role) => role === value);
}

const PARENTAGE: readonly RelationKind[] = PARENTAGE_KINDS.map(
  (kind): RelationKind => `parentage:${kind}`,
);

const PARTNERSHIP: readonly RelationKind[] = RELATIONSHIP_KINDS.map(
  (kind): RelationKind => `partnership:${kind}`,
);

/**
 * Which kinds the role can carry.
 *
 * A sibling has none to offer: it is not stored as itself, so there is nothing to qualify. The menu
 * hides the kind control entirely in that case rather than showing an empty or disabled one.
 */
export function kindsFor(role: LinkRole): readonly RelationKind[] {
  if (role === 'partner') return PARTNERSHIP;
  if (role === 'sibling') return [];
  return PARENTAGE;
}

export function defaultKindFor(role: LinkRole): RelationKind {
  return role === 'partner' ? 'partnership:marriage' : 'parentage:biological';
}

export function kindLabel(kind: RelationKind): string {
  return relationLabel(kind);
}

/** One relation to store: `source` holds the parent, or either partner. */
export interface PlannedLink {
  readonly source: string;
  readonly target: string;
  readonly kind: RelationKind;
}

export type LinkPlan =
  | { readonly ok: true; readonly links: readonly PlannedLink[] }
  | { readonly ok: false; readonly reason: string };

interface PlanInput {
  readonly role: LinkRole;
  /** Ignored for a sibling, which is always recorded as biological parentage. */
  readonly kind: RelationKind;
  /** The person whose connector was dragged. */
  readonly selfId: string;
  readonly otherId: string;
  /** Everyone recorded as a parent of `selfId`. Only consulted for a sibling. */
  readonly parentsOfSelf: readonly string[];
  /** Only used in the message when a sibling cannot be expressed. */
  readonly selfName: string;
}

/**
 * Turns one choice into the rows it implies.
 *
 * A list rather than a single row, because a sibling is two facts when there are two parents. The
 * caller feeds each one through the ordinary edit rules, so nothing here can bypass a guard.
 */
export function planLinks(input: PlanInput): LinkPlan {
  const { role, kind, selfId, otherId, parentsOfSelf, selfName } = input;

  if (selfId === otherId) {
    return { ok: false, reason: 'A person cannot be related to themselves.' };
  }

  if (role === 'sibling') {
    if (parentsOfSelf.length === 0) {
      return {
        ok: false,
        reason: `A sibling shares a parent, and ${selfName} has none recorded yet. Add a parent first, then a sibling.`,
      };
    }
    return {
      ok: true,
      links: parentsOfSelf.map((parent) => ({
        source: parent,
        target: otherId,
        /*
         * Biological, not copied from how `selfId` reaches that parent. Two siblings can reach the
         * same parent by different routes — one adopted, one not — so inheriting the kind would
         * assert something nobody said.
         */
        kind: 'parentage:biological' as const,
      })),
    };
  }

  /* Parentage is directional and partnership is not, so only the parent case swaps the ends. */
  if (role === 'parent') {
    return { ok: true, links: [{ source: otherId, target: selfId, kind }] };
  }
  return { ok: true, links: [{ source: selfId, target: otherId, kind }] };
}
