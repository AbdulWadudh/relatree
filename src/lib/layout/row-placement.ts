import type { SiblingGroup } from './family-groups';
import type { Point } from './generational';

/**
 * Placing one generation: the ordering rule and the spacing rule.
 *
 * Split out of `generational.ts` at the line ceiling, and the seam is a real one -- everything here
 * concerns a single row and knows nothing about generations, unions, or descent. Pure, like the rest
 * of `lib/layout`.
 */

/**
 * Orders a generation's groups by where their parents already sit.
 *
 * This is what keeps descent lines short and families from interleaving. A group whose parents are
 * not on the canvas — the top rank, or someone married in from outside — falls back to birth year,
 * then to its key, so the result is total and stable.
 */
export function orderGroups(
  groups: readonly SiblingGroup[],
  placed: ReadonlyMap<string, Point>,
): readonly SiblingGroup[] {
  const anchorOf = (group: SiblingGroup): number | null => {
    const xs = group.parents
      .map((parent) => placed.get(parent)?.x)
      .filter((x): x is number => x !== undefined);
    return xs.length === 0 ? null : xs.reduce((sum, x) => sum + x, 0) / xs.length;
  };

  return [...groups].sort((a, b) => {
    const left = anchorOf(a);
    const right = anchorOf(b);
    // Groups with placed parents lead, in their parents' order; the rest trail by birth year.
    if (left !== null && right !== null && left !== right) return left - right;
    if (left !== null && right === null) return -1;
    if (left === null && right !== null) return 1;
    if (a.earliestBorn !== b.earliestBorn) return a.earliestBorn - b.earliestBorn;
    return a.key.localeCompare(b.key);
  });
}

/** Mean x of whichever of these people are already placed, or null if none are. */
export function meanX(
  ids: readonly string[],
  positions: ReadonlyMap<string, Point>,
): number | null {
  const xs = ids.map((id) => positions.get(id)?.x).filter((x): x is number => x !== undefined);
  return xs.length === 0 ? null : xs.reduce((sum, x) => sum + x, 0) / xs.length;
}

/**
 * Places one generation's groups, each as close to its target centre as spacing allows.
 *
 * Reordering is the point, and it is what the previous version could not do. That one laid a row out
 * in birth order and then only ever pushed cards *right* to restore spacing, so if the initial order
 * was wrong the centring could not fix it: Vikram's parents ended up at the far right of the canvas
 * while Vikram sat at the far left, and his descent line ran the full width of the chart. Sorting by
 * target first lets a whole family swap sides.
 *
 * Groups stay intact and members keep their offsets within one, so couples and siblings cannot be
 * pulled apart by the sort. Ties fall back to the group key, which keeps the result deterministic.
 */
export function placeRow(
  groups: readonly SiblingGroup[],
  targetOf: (group: SiblingGroup) => number | null,
  positions: Map<string, Point>,
  y: number,
  stepX: number,
  groupStep: number,
) {
  const wanted = groups.map((group) => ({
    group,
    width: Math.max(0, group.members.length - 1) * stepX,
    target: targetOf(group),
  }));

  const ordered = [...wanted].sort((a, b) => {
    if (a.target !== null && b.target !== null && a.target !== b.target)
      return a.target - b.target;
    if (a.target !== null && b.target === null) return -1;
    if (a.target === null && b.target !== null) return 1;
    return a.group.key.localeCompare(b.group.key);
  });

  let cursor: number | null = null;
  const overshoots: number[] = [];
  const laid: { members: readonly string[]; left: number }[] = [];

  for (const entry of ordered) {
    const desired: number =
      entry.target === null ? (cursor ?? 0) : entry.target - entry.width / 2;
    const left: number = cursor === null ? desired : Math.max(desired, cursor);
    if (entry.target !== null) overshoots.push(left - desired);
    laid.push({ members: entry.group.members, left });
    cursor = left + entry.width + groupStep;
  }

  /*
   * Pull the row back by however far spacing pushed it.
   *
   * The loop above can only move a group *right*, because that is the only direction that resolves an
   * overlap without reordering. Sweeping repeatedly then ratchets: each pass shoves the row a little
   * further right than its targets asked for, and after three rounds the tree was a staircase
   * drifting off the canvas. A row's x is independent of every other row, so shifting all of it back
   * by the average overshoot costs nothing and undoes the ratchet.
   */
  const drift =
    overshoots.length === 0
      ? 0
      : overshoots.reduce((sum, value) => sum + value, 0) / overshoots.length;

  for (const entry of laid) {
    entry.members.forEach((id, index) => {
      positions.set(id, { x: entry.left - drift + index * stepX, y });
    });
  }
}
